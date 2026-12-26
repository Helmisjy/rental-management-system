import {
  calculateMobDemobSplitAmount,
  type DeliveryOrderDto,
  type DeliveryOrderStatus,
  type MobDemobBillingStatus,
  type ReturnCondition,
} from '@apexfleet/shared-types';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ApprovalService } from '../../approval/approval.service';
import {
  isUserOwnScoped,
  type AuthenticatedUser,
} from '../../auth/auth.decorators';
import {
  AllocationStatus as PrismaAllocationStatus,
  AllocationType as PrismaAllocationType,
  DeliveryOrderStatus as PrismaDoStatus,
  EquipmentStatus as PrismaEquipmentStatus,
  MobDemobBillingStatus as PrismaMobBillingStatus,
  Prisma,
  ProductRole as PrismaProductRole,
  ReturnCondition as PrismaReturnCondition,
  SalesOrderStatus as PrismaSoStatus,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  CreateDeliveryOrderDto,
  DeliverOrderDto,
  ReturnOrderDto,
} from './dto/delivery-order.dto';

const DO_INCLUDE = {
  salesOrder: {
    include: {
      customer: true,
      salesPic: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
    },
  },
  equipment: true,
};

type DeliveryOrderWithRelations = Prisma.OpsDeliveryOrderGetPayload<{
  include: typeof DO_INCLUDE;
}>;

@Injectable()
export class DeliveryOrderService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(forwardRef(() => ApprovalService))
    private readonly approvalService?: ApprovalService,
  ) {}

  async findAll(actor?: AuthenticatedUser): Promise<DeliveryOrderDto[]> {
    const ownOnly = isUserOwnScoped(actor, 'delivery_orders');
    const [records, resolveApproval] = await Promise.all([
      this.prisma.opsDeliveryOrder.findMany({
        where: {
          deletedAt: null,
          ...(ownOnly && actor
            ? { salesOrder: { salesPicId: actor.id } }
            : {}),
        },
        include: DO_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
      this.approvalService
        ? this.approvalService.buildModuleApprovalStateResolver(
            'DELIVERY_ORDER',
            actor,
          )
        : Promise.resolve(null),
    ]);
    return records.map((r) => ({
      ...this.mapToDto(r),
      ...(resolveApproval ? { approvalState: resolveApproval(r.id) } : {}),
    }));
  }

  async findOne(
    id: string,
    actor?: AuthenticatedUser,
  ): Promise<DeliveryOrderDto> {
    const [record, approvalState] = await Promise.all([
      this.findActiveOrThrow(id),
      this.approvalService
        ? this.approvalService.getDocumentApprovalStateSafe(
            'DELIVERY_ORDER',
            id,
            actor,
          )
        : Promise.resolve(undefined),
    ]);
    return {
      ...this.mapToDto(record),
      ...(approvalState ? { approvalState } : {}),
    };
  }

  async create(
    dto: CreateDeliveryOrderDto,
    actor?: AuthenticatedUser,
  ): Promise<DeliveryOrderDto> {
    const so = await this.prisma.comSalesOrder.findFirst({
      where: { id: dto.salesOrderId, deletedAt: null },
      include: {
        items: {
          include: { product: true },
        },
        charges: true,
      },
    });
    if (!so) {
      throw new NotFoundException('Sales Order tidak ditemukan.');
    }
    if (
      isUserOwnScoped(actor, 'delivery_orders') &&
      so.salesPicId !== actor!.id
    ) {
      throw new ForbiddenException(
        'Akses ditolak: Anda hanya dapat membuat Delivery Order untuk Sales Order milik Anda sendiri (Mode Own Leads).',
      );
    }
    if (
      so.status !== PrismaSoStatus.CONFIRMED &&
      so.status !== PrismaSoStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'Delivery Order hanya dapat dibuat dari Sales Order berstatus CONFIRMED atau ACTIVE.',
      );
    }

    const equipment = await this.prisma.mstEquipment.findFirst({
      where: { id: dto.equipmentId, deletedAt: null },
    });
    if (!equipment) {
      throw new NotFoundException('Unit equipment tidak ditemukan.');
    }

    const mobPct = dto.mobSplitPct ?? 50;
    const demobPct = dto.demobSplitPct ?? 50;
    if (mobPct + demobPct > 100) {
      throw new BadRequestException(
        'Total persentase Mobilization + Demobilization tidak boleh melebihi 100%.',
      );
    }

    // Resolve Mob/Demob contract amount for this specific Equipment Sequence in the SO:
    // Priority 1: Dedicated MOB_DEMOB product line for this sequenceNo
    // Priority 2: Legacy mobDemobFee column on this sequenceNo's equipment line
    // Priority 3: MOB_DEMOB additional charge on SO (fallback)
    const seqMobLine = so.items.find(
      (item) =>
        item.sequenceNo === dto.sequenceNo &&
        item.product?.productRole === PrismaProductRole.MOB_DEMOB,
    );
    const seqLegacyMobFee = so.items
      .filter((item) => item.sequenceNo === dto.sequenceNo)
      .reduce((sum, item) => sum + Number(item.mobDemobFee) * item.quantity, 0);
    const fallbackChargeMob = so.charges
      .filter((c) => c.chargeType === 'MOB_DEMOB')
      .reduce((sum, c) => sum + Number(c.lineSubtotal), 0);

    const mobDemobContractAmount = seqMobLine
      ? Number(seqMobLine.lineSubtotal)
      : seqLegacyMobFee > 0
        ? seqLegacyMobFee
        : fallbackChargeMob;

    const incomeAccountCode = seqMobLine?.product?.incomeAccountCode || '4102';
    const periods = Array.isArray(so.equipmentPeriods)
      ? (so.equipmentPeriods as Array<{
          sequence?: number;
          equipmentId?: string;
          equipmentCode?: string;
          equipmentType?: string;
          capacity?: string;
          startDate?: string;
          endDate?: string;
          rigger?: number;
          helper?: number;
          steelPlate?: number;
        }>)
      : [];
    const matchedPeriod =
      periods.find((p) => p.sequence === dto.sequenceNo) ??
      periods[dto.sequenceNo - 1];
    const resolvedOrderedEq =
      dto.orderedEquipment?.trim() ||
      (matchedPeriod
        ? `${dto.sequenceNo}. ${matchedPeriod.equipmentType ?? equipment.category} ${matchedPeriod.capacity ?? equipment.capacity}`.trim()
        : `${dto.sequenceNo}. ${equipment.category} ${equipment.capacity}`.trim());

    const autoEnableCharge = mobDemobContractAmount > 0;
    const resolvedDeliveryDate = dto.deliveryDate
      ? new Date(dto.deliveryDate)
      : null;
    const resolvedStartDate = dto.startDate
      ? new Date(dto.startDate)
      : matchedPeriod?.startDate
        ? new Date(matchedPeriod.startDate)
        : null;
    const resolvedEndDate = dto.endDate
      ? new Date(dto.endDate)
      : matchedPeriod?.endDate
        ? new Date(matchedPeriod.endDate)
        : null;

    const effRangeStart = resolvedStartDate ?? resolvedDeliveryDate;
    const effRangeEnd =
      resolvedEndDate ?? resolvedStartDate ?? resolvedDeliveryDate;

    const created = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = '5s'`);

        // Lock selected equipment row (prevents concurrent double-DO race conditions)
        await tx.$queryRaw(
          Prisma.sql`SELECT id FROM "mst_equipment" WHERE id = ${equipment.id} FOR UPDATE`,
        );

        // 1. Check overlapping DRAFT/DELIVERED DOs on this equipment
        await this.assertNoOverlappingDelivery(
          {
            equipmentId: equipment.id,
            equipmentCode: equipment.code,
            startDate: effRangeStart,
            endDate: effRangeEnd,
          },
          tx,
        );

        // 2. Cross-check active HARD_BOOKING / MAINTENANCE_BLOCK belonging to OTHER Sales Orders
        if (effRangeStart && effRangeEnd) {
          const rivalHard = await tx.opsEquipmentAllocation.findFirst({
            where: {
              equipmentId: equipment.id,
              status: PrismaAllocationStatus.ACTIVE,
              allocationType: {
                in: [
                  PrismaAllocationType.HARD_BOOKING,
                  PrismaAllocationType.MAINTENANCE_BLOCK,
                ],
              },
              OR: [
                { salesOrderId: null },
                { salesOrderId: { not: so.id } },
              ],
              reservedFrom: { lte: effRangeEnd },
              reservedTo: { gte: effRangeStart },
            },
            select: { referenceNo: true, reservedFrom: true, reservedTo: true },
          });
          if (rivalHard) {
            throw new ConflictException(
              `Unit ${equipment.code} sudah terkunci Hard Booking oleh ${rivalHard.referenceNo} (${rivalHard.reservedFrom.toISOString().slice(0, 10)} s.d ${rivalHard.reservedTo.toISOString().slice(0, 10)}). Pilih unit lain yang bebas konflik.`,
            );
          }
        }

        // 3. Generate atomic DO number via PostgreSQL sequence
        const doNo = await this.generateNextDoNumber(tx);

        // 4. Auto-Release on Unit Swap: if Marketing had locked a DIFFERENT unit for this SO row,
        //    release that unused HARD_BOOKING so the old unit immediately returns to Available
        if (
          matchedPeriod?.equipmentId &&
          matchedPeriod.equipmentId !== equipment.id
        ) {
          await tx.opsEquipmentAllocation.updateMany({
            where: {
              salesOrderId: so.id,
              equipmentId: matchedPeriod.equipmentId,
              status: PrismaAllocationStatus.ACTIVE,
              allocationType: PrismaAllocationType.HARD_BOOKING,
            },
            data: {
              status: PrismaAllocationStatus.RELEASED,
              releaseReason: `Unit diganti (swap) ke ${equipment.code} oleh Asset Control pada ${doNo}`,
              releasedBy: actor?.fullName || 'Fleet Operations',
            },
          });
        }

        // 5. Create Draft DO (no extra HARD_BOOKING row needed on Draft — Draft DO itself
        //    is cross-checked by checkAvailability() & SalesOrderService.confirm())
        return tx.opsDeliveryOrder.create({
          data: {
            doNo,
            salesOrderId: so.id,
            equipmentId: equipment.id,
            sequenceNo: dto.sequenceNo,
            orderedEquipment: resolvedOrderedEq,
            sourceLocation:
              dto.sourceLocation?.trim() ||
              equipment.location ||
              'Jakarta Main Yard',
            siteLocation: dto.siteLocation?.trim() || so.siteLocation,
            status: PrismaDoStatus.DRAFT,
            deliveryDate: resolvedDeliveryDate,
            startDate: resolvedStartDate,
            endDate: resolvedEndDate,
            riggerCount: dto.riggerCount ?? matchedPeriod?.rigger ?? 0,
            helperCount: dto.helperCount ?? matchedPeriod?.helper ?? 0,
            steelPlateCount:
              dto.steelPlateCount ?? matchedPeriod?.steelPlate ?? 0,
            hmStart: equipment.hourMeter,
            driverName: dto.driverName?.trim() ?? '',
            operatorName: dto.operatorName?.trim() ?? '',
            mobDemobContractAmount,
            chargeMobOnDelivery: dto.chargeMobOnDelivery ?? autoEnableCharge,
            mobSplitPct: mobPct,
            chargeDemobOnReturn: dto.chargeDemobOnReturn ?? autoEnableCharge,
            demobSplitPct: demobPct,
            incomeAccountCode,
            createdBy: actor?.fullName || 'Fleet Operations',
          },
          include: DO_INCLUDE,
        });
      },
      { maxWait: 15000, timeout: 30000 },
    );

    return this.mapToDto(created);
  }

  /**
   * Marks DO as DELIVERED (Delivery Out):
   * 1. K3 Hard-Gate: Blocks delivery if unit SIA/SILO certificate is expired.
   * 2. Atomically updates mst_equipment.status -> ON_RENTAL & location -> siteLocation.
   * 3. PSAK 72 Charge Option: Recognizes mobSplitPct (default 50%) of Mob/Demob as Billable Revenue.
   */
  async markDelivered(
    id: string,
    dto: DeliverOrderDto,
  ): Promise<DeliveryOrderDto> {
    const existing = await this.findActiveOrThrow(id);
    if (existing.status !== PrismaDoStatus.DRAFT) {
      throw new BadRequestException(
        'Hanya Delivery Order berstatus DRAFT yang dapat di-deliver.',
      );
    }

    // Matrix Approval Hard-Gate for Delivery Order
    const doApprovalCfg = await this.prisma.sysApprovalConfig.findUnique({
      where: { module: 'DELIVERY_ORDER' },
      select: { isActive: true, steps: { select: { id: true } } },
    });
    if (doApprovalCfg?.isActive && doApprovalCfg.steps.length > 0) {
      const approvedReq = await this.prisma.sysApprovalRequest.findFirst({
        where: {
          module: 'DELIVERY_ORDER',
          documentId: existing.id,
          status: 'APPROVED',
        },
        select: { id: true },
      });
      if (!approvedReq) {
        throw new BadRequestException(
          `Matrix Approval Delivery Order aktif: DO ${existing.doNo} wajib menyelesaikan seluruh step persetujuan di Detail DO sebelum Mark Delivered.`,
        );
      }
    }

    if (dto.mobSplitPct + dto.demobSplitPct > 100) {
      throw new BadRequestException(
        'Total persentase Mobilization + Demobilization tidak boleh melebihi 100%.',
      );
    }

    // K3 Hard-Gate: Check SIA/SILO expiry on delivery date
    const deliveryDate = new Date(dto.deliveryDate);
    if (existing.equipment.siaExpiry < deliveryDate) {
      throw new BadRequestException(
        `K3 Hard-Gate: Pengiriman ditolak! Sertifikat SIA/SILO unit ${existing.equipment.code} sudah kedaluwarsa (${existing.equipment.siaExpiry.toISOString().slice(0, 10)}). Perpanjang SIA terlebih dahulu di Equipment Master.`,
      );
    }

    const effectiveStart = dto.startDate
      ? new Date(dto.startDate)
      : existing.startDate ?? deliveryDate;
    const effectiveEnd = dto.endDate
      ? new Date(dto.endDate)
      : existing.endDate ?? effectiveStart;

    const contractAmt = Number(existing.mobDemobContractAmount);
    const recognizedMob = calculateMobDemobSplitAmount(
      contractAmt,
      dto.chargeMobOnDelivery,
      dto.mobSplitPct,
    );
    const nextBillingStatus =
      recognizedMob > 0
        ? dto.mobSplitPct >= 100 || !dto.chargeDemobOnReturn
          ? PrismaMobBillingStatus.FULLY_RECOGNIZED
          : PrismaMobBillingStatus.MOB_RECOGNIZED
        : PrismaMobBillingStatus.NONE;

    const updated = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = '5s'`);
        await tx.$queryRaw(
          Prisma.sql`SELECT id FROM "mst_equipment" WHERE id = ${existing.equipmentId} FOR UPDATE`,
        );

        // Anti-Double-Delivery inside row-locked transaction
        await this.assertNoOverlappingDelivery(
          {
            excludeDoId: existing.id,
            equipmentId: existing.equipmentId,
            equipmentCode: existing.equipment.code,
            startDate: effectiveStart,
            endDate: effectiveEnd,
          },
          tx,
        );

        // Cross-check active HARD_BOOKING / MAINTENANCE_BLOCK of OTHER Sales Orders
        const rivalHard = await tx.opsEquipmentAllocation.findFirst({
          where: {
            equipmentId: existing.equipmentId,
            status: PrismaAllocationStatus.ACTIVE,
            allocationType: {
              in: [
                PrismaAllocationType.HARD_BOOKING,
                PrismaAllocationType.MAINTENANCE_BLOCK,
              ],
            },
            OR: [
              { salesOrderId: null },
              { salesOrderId: { not: existing.salesOrderId } },
            ],
            reservedFrom: { lte: effectiveEnd },
            reservedTo: { gte: effectiveStart },
          },
          select: { referenceNo: true },
        });
        if (rivalHard) {
          throw new ConflictException(
            `Pengiriman ditolak: Unit ${existing.equipment.code} saat ini terkunci oleh ${rivalHard.referenceNo} pada periode tersebut.`,
          );
        }

        await tx.mstEquipment.update({
          where: { id: existing.equipmentId },
          data: {
            status: PrismaEquipmentStatus.ON_RENTAL,
          location: existing.siteLocation || existing.salesOrder.siteLocation,
          hourMeter: Math.max(existing.equipment.hourMeter, dto.hmStart),
          lockedBy: `${existing.salesOrder.soNo} (${existing.doNo})`,
        },
      });

      await tx.comSalesOrder.update({
        where: { id: existing.salesOrderId },
        data: { status: PrismaSoStatus.ACTIVE },
      });

      const effStart = dto.startDate
        ? new Date(dto.startDate)
        : (existing.startDate ?? deliveryDate);
      const effEnd = dto.endDate
        ? new Date(dto.endDate)
        : (existing.endDate ?? effStart);

      // Auto-release any competing SOFT_BOOKINGs on this unit overlapping the delivery period
      await tx.opsEquipmentAllocation.updateMany({
        where: {
          equipmentId: existing.equipmentId,
          status: PrismaAllocationStatus.ACTIVE,
          allocationType: PrismaAllocationType.SOFT_BOOKING,
          reservedFrom: { lte: effEnd },
          reservedTo: { gte: effStart },
        },
        data: {
          status: PrismaAllocationStatus.RELEASED,
          releaseReason: `Superseded by Delivery ${existing.doNo} (${existing.salesOrder.soNo})`,
          releasedBy: 'Auto-Booking Engine',
        },
      });

      // Ensure an active HARD_BOOKING exists for this SO + Equipment
      const existingHard = await tx.opsEquipmentAllocation.findFirst({
        where: {
          equipmentId: existing.equipmentId,
          salesOrderId: existing.salesOrderId,
          status: PrismaAllocationStatus.ACTIVE,
          allocationType: PrismaAllocationType.HARD_BOOKING,
        },
      });
      if (!existingHard) {
        await tx.opsEquipmentAllocation.create({
          data: {
            equipmentId: existing.equipmentId,
            salesOrderId: existing.salesOrderId,
            referenceNo: existing.salesOrder.soNo,
            customerName: existing.salesOrder.customer.name,
            projectName: existing.salesOrder.projectName,
            siteLocation:
              dto.siteLocation?.trim() ||
              existing.siteLocation ||
              existing.salesOrder.siteLocation,
            marketingPic:
              existing.salesOrder.salesPic?.fullName ||
              existing.salesOrder.createdBy,
            allocationType: PrismaAllocationType.HARD_BOOKING,
            status: PrismaAllocationStatus.ACTIVE,
            reservedFrom: effStart,
            reservedTo: effEnd,
            expiresAt: null,
          },
        });
      }

      return tx.opsDeliveryOrder.update({
        where: { id },
        data: {
          status: PrismaDoStatus.DELIVERED,
          deliveryDate,
          ...(dto.startDate ? { startDate: new Date(dto.startDate) } : {}),
          ...(dto.endDate ? { endDate: new Date(dto.endDate) } : {}),
          ...(dto.sourceLocation !== undefined
            ? { sourceLocation: dto.sourceLocation.trim() }
            : {}),
          ...(dto.siteLocation !== undefined
            ? { siteLocation: dto.siteLocation.trim() }
            : {}),
          ...(dto.riggerCount !== undefined
            ? { riggerCount: dto.riggerCount }
            : {}),
          ...(dto.helperCount !== undefined
            ? { helperCount: dto.helperCount }
            : {}),
          ...(dto.steelPlateCount !== undefined
            ? { steelPlateCount: dto.steelPlateCount }
            : {}),
          hmStart: dto.hmStart,
          bastOutNo: dto.bastOutNo.trim(),
          driverName: dto.driverName?.trim() ?? existing.driverName,
          operatorName: dto.operatorName?.trim() ?? existing.operatorName,
          chargeMobOnDelivery: dto.chargeMobOnDelivery,
          mobSplitPct: dto.mobSplitPct,
          chargeDemobOnReturn: dto.chargeDemobOnReturn,
          demobSplitPct: dto.demobSplitPct,
          recognizedMobAmount: recognizedMob,
          mobDemobBillingStatus: nextBillingStatus,
        },
        include: DO_INCLUDE,
      });
      },
      { maxWait: 15000, timeout: 30000 },
    );

    return this.mapToDto(updated);
  }

  /**
   * Marks DO as RETURNED (Return In / Demobilization):
   * 1. Atomically updates mst_equipment.status -> AVAILABLE (GOOD) or UNDER_REPAIR (NEEDS_REPAIR) + HM Akhir.
   * 2. Releases active HARD_BOOKING allocation for this SO + Equipment.
   * 3. PSAK 72 Charge Option: Recognizes remaining demobSplitPct (default 50%) of Mob/Demob as Billable Revenue.
   */
  async markReturned(
    id: string,
    dto: ReturnOrderDto,
  ): Promise<DeliveryOrderDto> {
    const existing = await this.findActiveOrThrow(id);
    if (existing.status !== PrismaDoStatus.DELIVERED) {
      throw new BadRequestException(
        'Hanya Delivery Order berstatus DELIVERED yang dapat diproses Return In.',
      );
    }

    if (dto.hmEnd < existing.hmStart) {
      throw new BadRequestException(
        `HM Akhir (${dto.hmEnd}) tidak boleh lebih kecil dari HM Awal (${existing.hmStart}).`,
      );
    }

    const mobPctUsed = existing.chargeMobOnDelivery
      ? Number(existing.mobSplitPct)
      : 0;
    const demobPctUsed = dto.chargeDemobOnReturn ? dto.demobSplitPct : 0;
    if (mobPctUsed + demobPctUsed > 100) {
      throw new BadRequestException(
        `Total persentase Mob (${mobPctUsed}%) + Demob (${demobPctUsed}%) melebihi 100%.`,
      );
    }

    const contractAmt = Number(existing.mobDemobContractAmount);
    const recognizedDemob = calculateMobDemobSplitAmount(
      contractAmt,
      dto.chargeDemobOnReturn,
      dto.demobSplitPct,
    );
    const totalRecognized = Number(existing.recognizedMobAmount) + recognizedDemob;
    const nextBillingStatus =
      totalRecognized > 0
        ? PrismaMobBillingStatus.FULLY_RECOGNIZED
        : PrismaMobBillingStatus.NONE;

    const nextEqStatus =
      dto.returnCondition === 'NEEDS_REPAIR'
        ? PrismaEquipmentStatus.UNDER_REPAIR
        : PrismaEquipmentStatus.AVAILABLE;

    const updated = await this.prisma.$transaction(
      async (tx) => {
        await tx.mstEquipment.update({
          where: { id: existing.equipmentId },
          data: {
            status: nextEqStatus,
          location:
            dto.returnCondition === 'NEEDS_REPAIR'
              ? 'Central Workshop'
              : 'Jakarta Main Yard',
          hourMeter: Math.max(existing.equipment.hourMeter, dto.hmEnd),
          lockedBy:
            dto.returnCondition === 'NEEDS_REPAIR'
              ? `Pending Repair (${existing.doNo})`
              : 'Unlocked (Ready for Allocation)',
        },
      });

      await tx.opsEquipmentAllocation.updateMany({
        where: {
          salesOrderId: existing.salesOrderId,
          equipmentId: existing.equipmentId,
          status: PrismaAllocationStatus.ACTIVE,
        },
        data: {
          status: PrismaAllocationStatus.RELEASED,
          releaseReason: `Unit returned via ${existing.doNo}`,
          releasedBy: 'Fleet Operations',
        },
      });

      return tx.opsDeliveryOrder.update({
        where: { id },
        data: {
          status: PrismaDoStatus.RETURNED,
          returnDate: new Date(dto.returnDate),
          hmEnd: dto.hmEnd,
          bastInNo: dto.bastInNo.trim(),
          returnCondition: dto.returnCondition as PrismaReturnCondition,
          returnNotes: dto.returnNotes?.trim() ?? '',
          chargeDemobOnReturn: dto.chargeDemobOnReturn,
          demobSplitPct: dto.demobSplitPct,
          recognizedDemobAmount: recognizedDemob,
          mobDemobBillingStatus: nextBillingStatus,
        },
        include: DO_INCLUDE,
      });
      },
      { maxWait: 15000, timeout: 30000 },
    );

    return this.mapToDto(updated);
  }

  /**
   * Prevents double delivery ("Overlapping Delivery"):
   * 1. Always blocks if the same equipment still has another DELIVERED DO (not yet RETURNED).
   * 2. Blocks if the same equipment has another DRAFT DO whose [startDate, endDate] overlaps.
   */
  private async assertNoOverlappingDelivery(
    params: {
      excludeDoId?: string;
      equipmentId: string;
      equipmentCode: string;
      startDate: Date | null;
      endDate: Date | null;
    },
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<void> {
    const activeOthers = await db.opsDeliveryOrder.findMany({
      where: {
        equipmentId: params.equipmentId,
        deletedAt: null,
        status: { in: [PrismaDoStatus.DRAFT, PrismaDoStatus.DELIVERED] },
        ...(params.excludeDoId ? { id: { not: params.excludeDoId } } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });

    for (const other of activeOthers) {
      const otherStart = other.startDate ?? other.deliveryDate;
      const otherEnd = other.endDate ?? otherStart;
      const periodLabel = otherStart
        ? `${otherStart.toISOString().slice(0, 10)}${otherEnd ? ` s.d ${otherEnd.toISOString().slice(0, 10)}` : ''}`
        : 'periode aktif';

      // Condition A: Physical unit is still on-site (DELIVERED and not yet RETURNED)
      if (other.status === PrismaDoStatus.DELIVERED) {
        throw new ConflictException(
          `Overlapping Delivery: Unit ${params.equipmentCode} masih aktif dikirim pada ${other.doNo} (${periodLabel}) dan belum berstatus RETURNED. Selesaikan Return In terlebih dahulu atau pilih unit lain.`,
        );
      }

      // Condition B: Another DRAFT DO overlaps in date range (or both have no dates)
      if (params.startDate && otherStart) {
        const reqEnd = params.endDate ?? params.startDate;
        const cmpEnd = otherEnd ?? otherStart;
        const overlaps =
          params.startDate <= cmpEnd && reqEnd >= otherStart;
        if (overlaps) {
          throw new ConflictException(
            `Overlapping Delivery: Jadwal unit ${params.equipmentCode} bentrok dengan ${other.doNo} (${periodLabel}, status DRAFT). Sesuaikan tanggal atau pilih unit lain.`,
          );
        }
      }
    }
  }

  private async findActiveOrThrow(
    id: string,
  ): Promise<DeliveryOrderWithRelations> {
    const record = await this.prisma.opsDeliveryOrder.findFirst({
      where: { id, deletedAt: null },
      include: DO_INCLUDE,
    });
    if (!record) {
      throw new NotFoundException(
        `Delivery Order dengan ID "${id}" tidak ditemukan.`,
      );
    }
    return record;
  }

  /**
   * Generates atomic sequential DO number (DO00001, DO00002, ...) via PostgreSQL sequence ops_do_no_seq.
   * Zero race condition under concurrent Fleet Ops requests.
   */
  private async generateNextDoNumber(
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<string> {
    try {
      const rows = await db.$queryRawUnsafe<Array<{ next_val: bigint | number }>>(
        `SELECT nextval('"ops_do_no_seq"') AS next_val`,
      );
      const seq = Number(rows[0]?.next_val ?? 0);
      if (seq > 0) {
        return `DO${String(seq).padStart(5, '0')}`;
      }
    } catch {
      // Graceful fallback if sequence not yet initialized
    }

    const count = await db.opsDeliveryOrder.count();
    let seq = count + 1;
    let candidate = `DO${String(seq).padStart(5, '0')}`;
    while (
      await db.opsDeliveryOrder.findUnique({
        where: { doNo: candidate },
        select: { id: true },
      })
    ) {
      seq += 1;
      candidate = `DO${String(seq).padStart(5, '0')}`;
    }
    return candidate;
  }

  private mapToDto(record: DeliveryOrderWithRelations): DeliveryOrderDto {
    const recMob = Number(record.recognizedMobAmount);
    const recDemob = Number(record.recognizedDemobAmount);
    return {
      id: record.id,
      doNo: record.doNo,
      salesOrderId: record.salesOrderId,
      salesOrderNo: record.salesOrder.soNo,
      customerName: record.salesOrder.customer.name,
      projectName: record.salesOrder.projectName,
      salesPicId: record.salesOrder.salesPicId ?? null,
      salesPicName: record.salesOrder.salesPic?.fullName ?? '',
      salesPicEmail: record.salesOrder.salesPic?.email ?? '',
      rentalScheme: record.salesOrder.rentalScheme as 'WET' | 'DRY',
      equipmentId: record.equipmentId,
      equipmentCode: record.equipment.code,
      equipmentModel: record.equipment.model,
      equipmentSiaExpiry: record.equipment.siaExpiry.toISOString().slice(0, 10),
      sequenceNo: record.sequenceNo,
      orderedEquipment:
        record.orderedEquipment ||
        `${record.sequenceNo}. ${record.equipment.category} ${record.equipment.capacity}`.trim(),
      sourceLocation: record.sourceLocation || 'Jakarta Main Yard',
      siteLocation: record.siteLocation,
      deliveryLocation: record.siteLocation,
      status: record.status as DeliveryOrderStatus,
      deliveryDate: record.deliveryDate
        ? record.deliveryDate.toISOString().slice(0, 10)
        : null,
      startDate: record.startDate
        ? record.startDate.toISOString().slice(0, 10)
        : null,
      endDate: record.endDate
        ? record.endDate.toISOString().slice(0, 10)
        : null,
      riggerCount: record.riggerCount,
      helperCount: record.helperCount,
      steelPlateCount: record.steelPlateCount,
      hmStart: record.hmStart,
      bastOutNo: record.bastOutNo,
      driverName: record.driverName,
      operatorName: record.operatorName,
      returnDate: record.returnDate
        ? record.returnDate.toISOString().slice(0, 10)
        : null,
      hmEnd: record.hmEnd,
      bastInNo: record.bastInNo,
      returnCondition: (record.returnCondition as ReturnCondition | null) ?? null,
      returnNotes: record.returnNotes,
      mobDemobContractAmount: Number(record.mobDemobContractAmount),
      chargeMobOnDelivery: record.chargeMobOnDelivery,
      mobSplitPct: Number(record.mobSplitPct),
      chargeDemobOnReturn: record.chargeDemobOnReturn,
      demobSplitPct: Number(record.demobSplitPct),
      recognizedMobAmount: recMob,
      recognizedDemobAmount: recDemob,
      totalRecognizedMobDemob: recMob + recDemob,
      mobDemobBillingStatus: record.mobDemobBillingStatus as MobDemobBillingStatus,
      incomeAccountCode: record.incomeAccountCode,
      createdBy: record.createdBy,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }
}

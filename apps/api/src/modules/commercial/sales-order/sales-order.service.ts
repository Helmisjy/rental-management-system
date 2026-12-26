import {
  DEFAULT_QUOTATION_RESPONSIBILITIES,
  deriveHourlyRateFromContract,
  type BillingUom,
  type ChargeRule,
  type ChargeType,
  type QuotationEquipmentPeriodDto,
  type QuotationResponsibilityDto,
  type RentalScheme,
  type SalesOrderDto,
  type SalesOrderStatus,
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
  BillingUom as PrismaBillingUom,
  ChargeRule as PrismaChargeRule,
  DeliveryOrderStatus as PrismaDoStatus,
  Prisma,
  QuotationStatus as PrismaQuotationStatus,
  RentalScheme as PrismaRentalScheme,
  SalesOrderStatus as PrismaSalesOrderStatus,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type { UpdateSalesOrderDto } from './dto/sales-order.dto';

const SO_INCLUDE = {
  customer: true,
  salesPic: {
    select: {
      id: true,
      fullName: true,
      email: true,
    },
  },
  uomRef: true,
  items: {
    include: {
      product: true,
      category: true,
      equipment: true,
    },
    orderBy: [{ sequenceNo: 'asc' as const }, { createdAt: 'asc' as const }],
  },
  charges: {
    orderBy: { createdAt: 'asc' as const },
  },
  deliveryOrders: {
    where: { deletedAt: null },
    select: { id: true },
  },
  timesheets: {
    where: { deletedAt: null },
    select: { id: true },
  },
  invoices: {
    where: { deletedAt: null },
    select: { id: true },
  },
};

type SalesOrderWithRelations = Prisma.ComSalesOrderGetPayload<{
  include: typeof SO_INCLUDE;
}>;

@Injectable()
export class SalesOrderService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(forwardRef(() => ApprovalService))
    private readonly approvalService?: ApprovalService,
  ) {}

  async findAll(actor?: AuthenticatedUser): Promise<SalesOrderDto[]> {
    const ownOnly = isUserOwnScoped(actor, 'sales_orders');
    const [records, resolveApproval] = await Promise.all([
      this.prisma.comSalesOrder.findMany({
        where: {
          deletedAt: null,
          ...(ownOnly && actor ? { salesPicId: actor.id } : {}),
        },
        include: SO_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
      this.approvalService
        ? this.approvalService.buildModuleApprovalStateResolver(
            'SALES_ORDER',
            actor,
          )
        : Promise.resolve(null),
    ]);
    return records.map((record) => ({
      ...this.mapToDto(record),
      ...(resolveApproval
        ? { approvalState: resolveApproval(record.id) }
        : {}),
    }));
  }

  async findOne(
    id: string,
    actor?: AuthenticatedUser,
  ): Promise<SalesOrderDto> {
    const [record, approvalState] = await Promise.all([
      this.findActiveOrThrow(id),
      this.approvalService
        ? this.approvalService.getDocumentApprovalStateSafe(
            'SALES_ORDER',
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

  /**
   * Converts an APPROVED Quotation into a DRAFT Sales Order, preserving the EXACT same document number
   * (soNo === quotationNo) for seamless traceability through Delivery, Timesheet, and Invoicing.
   */
  async convertFromQuotation(
    quotationId: string,
    actor?: AuthenticatedUser,
  ): Promise<SalesOrderDto> {
    const quotation = await this.prisma.comQuotation.findFirst({
      where: { id: quotationId, deletedAt: null },
      include: {
        items: true,
        charges: true,
        salesOrder: true,
      },
    });

    if (!quotation) {
      throw new NotFoundException('Quotation tidak ditemukan.');
    }
    if (
      isUserOwnScoped(actor, 'sales_orders') &&
      quotation.salesPicId !== actor!.id
    ) {
      throw new ForbiddenException(
        'Akses ditolak: Anda hanya dapat mengonversi Quotation milik Anda sendiri menjadi Sales Order.',
      );
    }
    if (quotation.salesOrder) {
      throw new ConflictException(
        `Quotation ${quotation.quotationNo} sudah pernah dikonversi menjadi Sales Order.`,
      );
    }
    if (quotation.status !== PrismaQuotationStatus.APPROVED) {
      throw new BadRequestException(
        'Hanya Quotation berstatus APPROVED yang dapat dikonversi menjadi Sales Order.',
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const firstItem = quotation.items[0];
      const preferredUomCode =
        firstItem?.uom === PrismaBillingUom.LUMPSUM
          ? 'LS'
          : quotation.rentalScheme === PrismaRentalScheme.DRY
            ? 'MO-FIXED'
            : firstItem?.uom === PrismaBillingUom.HOURS
              ? 'HR'
              : 'MO-200H';

      const defaultUom = quotation.uomId
        ? null
        : await tx.mstUom.findFirst({
            where: { code: preferredUomCode, deletedAt: null },
          });

      const resolvedUomId = quotation.uomId ?? defaultUom?.id ?? null;
      const rateMultiplier =
        quotation.rateMultiplier ||
        defaultUom?.hoursMultiplier ||
        firstItem?.refHoursPerMonth ||
        200;
      const chargeRule =
        quotation.chargeRule ??
        defaultUom?.defaultChargeRule ??
        (quotation.rentalScheme === PrismaRentalScheme.DRY
          ? PrismaChargeRule.FIXED
          : PrismaChargeRule.ACTUAL_HOURS);

      const fallbackHourly = firstItem
        ? firstItem.uom === PrismaBillingUom.HOURS
          ? Number(firstItem.unitRate)
          : deriveHourlyRateFromContract(
              Number(firstItem.unitRate),
              rateMultiplier,
            )
        : 0;
      const resolvedEqRate =
        Number(quotation.equipmentRate) > 0
          ? Number(quotation.equipmentRate)
          : fallbackHourly;
      const resolvedEqOtRate =
        Number(quotation.equipmentOtRate) > 0
          ? Number(quotation.equipmentOtRate)
          : firstItem
            ? Number(firstItem.overtimeRate) || resolvedEqRate
            : resolvedEqRate;
      const resolvedOpRate =
        quotation.rentalScheme === PrismaRentalScheme.DRY
          ? 0
          : Number(quotation.operatorRate);
      const resolvedOpOtRate =
        quotation.rentalScheme === PrismaRentalScheme.DRY
          ? 0
          : Number(quotation.operatorOtRate);

      const so = await tx.comSalesOrder.create({
        data: {
          soNo: quotation.quotationNo,
          quotationId: quotation.id,
          customerId: quotation.customerId,
          salesPicId: quotation.salesPicId ?? actor?.id ?? null,
          picName: quotation.picName,
          projectName: quotation.projectName,
          siteLocation: quotation.siteLocation,
          pricelistLabel: quotation.pricelistLabel,
          orderDate: new Date(),
          validUntil: quotation.validUntil,
          paymentTerm: quotation.paymentTerm,
          workingType: quotation.workingType,
          budgetHours: quotation.budgetHours,
          budgetAmount: quotation.budgetAmount,
          rentalScheme: quotation.rentalScheme,
          status: PrismaSalesOrderStatus.DRAFT,
          subtotal: quotation.subtotal,
          discountAmount: quotation.discountAmount,
          dppAmount: quotation.dppAmount,
          ppnRate: quotation.ppnRate,
          ppnAmount: quotation.ppnAmount,
          grandTotal: quotation.grandTotal,
          notes: quotation.notes,
          equipmentPeriods: quotation.equipmentPeriods as Prisma.InputJsonValue,
          responsibilities: quotation.responsibilities as Prisma.InputJsonValue,
          uomId: resolvedUomId,
          rateMultiplier,
          chargeRule,
          workHoursMorning: quotation.workHoursMorning,
          workHoursAfternoon: quotation.workHoursAfternoon,
          workHoursEvening: quotation.workHoursEvening,
          minWorkingHours: quotation.minWorkingHours,
          startWorkingTime: quotation.startWorkingTime,
          endWorkingTime: quotation.endWorkingTime,
          equipmentRate: resolvedEqRate,
          equipmentOtRate: resolvedEqOtRate,
          operatorRate: resolvedOpRate,
          operatorOtRate: resolvedOpOtRate,
          createdBy: actor?.fullName || quotation.createdBy,
          items: {
            create: quotation.items.map((item) => ({
              sequenceNo: item.sequenceNo,
              productId: item.productId,
              productLabel: item.productLabel,
              categoryId: item.categoryId,
              equipmentId: item.equipmentId,
              uom: item.uom,
              requiresTimesheet: item.requiresTimesheet,
              quantity: item.quantity,
              duration: item.duration,
              refHoursPerMonth: item.refHoursPerMonth,
              unitRate: item.unitRate,
              overtimeRate: item.overtimeRate,
              mobDemobFee: item.mobDemobFee,
              lineSubtotal: item.lineSubtotal,
            })),
          },
          charges: {
            create: quotation.charges.map((charge) => ({
              chargeType: charge.chargeType,
              description: charge.description,
              quantity: charge.quantity,
              unitLabel: charge.unitLabel,
              unitRate: charge.unitRate,
              lineSubtotal: charge.lineSubtotal,
            })),
          },
        },
        include: SO_INCLUDE,
      });

      await tx.comQuotation.update({
        where: { id: quotation.id },
        data: {
          status: PrismaQuotationStatus.CONVERTED_TO_SO,
          salesOrderRef: quotation.quotationNo,
        },
      });

      // Link any existing SOFT_BOOKING from this quotation to the newly created Sales Order
      await tx.opsEquipmentAllocation.updateMany({
        where: {
          quotationId: quotation.id,
          status: PrismaAllocationStatus.ACTIVE,
        },
        data: {
          salesOrderId: so.id,
        },
      });

      return so;
    });

    return this.mapToDto(created);
  }

  async update(
    id: string,
    _dto: UpdateSalesOrderDto,
    actor?: AuthenticatedUser,
  ): Promise<SalesOrderDto> {
    const existing = await this.findActiveOrThrow(id);
    if (
      isUserOwnScoped(actor, 'sales_orders') &&
      existing.salesPicId !== actor!.id
    ) {
      throw new ForbiddenException(
        'Akses ditolak: Role Anda berada pada mode See Own Leads dan tidak dapat mengubah Sales Order milik Sales PIC lain.',
      );
    }
    throw new BadRequestException(
      'Sales Order bersifat read-only karena berasal dari Quotation yang sudah di-approve. Perubahan hanya dapat dilakukan pada Quotation sebelum approval.',
    );
  }

  /**
   * Confirms a DRAFT Sales Order:
   * 1. Blocks confirmation if Customer is on CREDIT_HOLD.
   * 2. Atomically upgrades linked SOFT_BOOKINGs (or creates new HARD_BOOKINGs) for all assigned units.
   */
  async confirm(
    id: string,
    actorName?: string,
    bypassMatrixGuard = false,
  ): Promise<SalesOrderDto> {
    if (!bypassMatrixGuard) {
      const cfg = await this.prisma.sysApprovalConfig.findUnique({
        where: { module: 'SALES_ORDER' },
        select: { isActive: true, steps: { select: { id: true } } },
      });
      if (cfg?.isActive && cfg.steps.length > 0) {
        throw new BadRequestException(
          'Matrix Approval Sales Order aktif. Ajukan & selesaikan seluruh step persetujuan pada panel Approval Workflow.',
        );
      }
    }
    const existing = await this.findActiveOrThrow(id);
    if (existing.status !== PrismaSalesOrderStatus.DRAFT) {
      throw new BadRequestException(
        'Hanya Sales Order berstatus DRAFT yang dapat dikonfirmasi.',
      );
    }

    if (
      existing.customer.creditHold ||
      existing.customer.creditTier === 'CREDIT_HOLD'
    ) {
      throw new BadRequestException(
        `Konfirmasi ditolak: Customer "${existing.customer.name}" berstatus CREDIT HOLD. Hubungi Finance/VP untuk otorisasi.`,
      );
    }

    const periods = Array.isArray(existing.equipmentPeriods)
      ? (existing.equipmentPeriods as unknown as QuotationEquipmentPeriodDto[])
      : [];

    const { confirmed, confirmSummary } = await this.prisma.$transaction(
      async (tx) => {
        // Guard against indefinite lock waits on PgBouncer/cloud connections
        await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = '5s'`);

        // 1. Fetch existing linked SOFT_BOOKINGs for this SO / source Quotation
        const existingSofts = await tx.opsEquipmentAllocation.findMany({
          where: {
            status: PrismaAllocationStatus.ACTIVE,
            allocationType: PrismaAllocationType.SOFT_BOOKING,
            OR: [
              { salesOrderId: existing.id },
              ...(existing.quotationId
                ? [{ quotationId: existing.quotationId }]
                : []),
            ],
          },
        });

        // 2. Collect all distinct equipment IDs sorted ASC (deadlock-free lock order)
        const allLockEqIds = Array.from(
          new Set(
            [
              ...existingSofts.map((s) => s.equipmentId),
              ...periods.map((p) => p.equipmentId),
              ...existing.items.map((it) => it.equipmentId),
            ].filter((v): v is string => Boolean(v)),
          ),
        ).sort();

        // 3. Pessimistic Row-Lock on mst_equipment (serializes concurrent SO confirmations for the same unit)
        if (allLockEqIds.length > 0) {
          await tx.$queryRaw(
            Prisma.sql`SELECT id FROM "mst_equipment" WHERE id IN (${Prisma.join(allLockEqIds)}) ORDER BY id ASC FOR UPDATE`,
          );
        }

        // 4. Parallel cross-check against BOTH active HARD/MAINT allocations AND active DRAFT/DELIVERED DOs of other SOs
        const [existingHardBlocks, existingActiveDos] =
          allLockEqIds.length > 0
            ? await Promise.all([
                tx.opsEquipmentAllocation.findMany({
                  where: {
                    equipmentId: { in: allLockEqIds },
                    status: PrismaAllocationStatus.ACTIVE,
                    allocationType: {
                      in: [
                        PrismaAllocationType.HARD_BOOKING,
                        PrismaAllocationType.MAINTENANCE_BLOCK,
                      ],
                    },
                  },
                  select: {
                    id: true,
                    equipmentId: true,
                    salesOrderId: true,
                    referenceNo: true,
                    reservedFrom: true,
                    reservedTo: true,
                  },
                }),
                tx.opsDeliveryOrder.findMany({
                  where: {
                    equipmentId: { in: allLockEqIds },
                    deletedAt: null,
                    salesOrderId: { not: existing.id },
                    status: {
                      in: [PrismaDoStatus.DRAFT, PrismaDoStatus.DELIVERED],
                    },
                  },
                  select: {
                    id: true,
                    doNo: true,
                    equipmentId: true,
                    status: true,
                    deliveryDate: true,
                    startDate: true,
                    endDate: true,
                    salesOrder: { select: { soNo: true } },
                  },
                }),
              ])
            : [[], []];

        // Track locks acquired within this SO itself (prevents 2 rows in same SO double-locking same unit on overlapping dates)
        const selfAcquiredRanges: Array<{
          equipmentId: string;
          from: Date;
          to: Date;
        }> = [];
        const wonSoftIds = new Set<string>();
        const lostSoftIds = new Set<string>();
        const newHardBookingRows: Prisma.OpsEquipmentAllocationCreateManyInput[] =
          [];
        const rivalSoftReleases: Array<{
          excludeId?: string;
          equipmentId: string;
          from: Date;
          to: Date;
        }> = [];
        const nullifiedSequences = new Set<number>();
        const conflictMessages: string[] = [];
        let lockedCount = 0;
        let pendingAssignmentCount = 0;

        const findConflictRef = (
          equipmentId: string,
          fromDate: Date,
          toDate: Date,
          excludeAllocId?: string,
        ): string | null => {
          const hardHit = existingHardBlocks.find(
            (h) =>
              h.id !== excludeAllocId &&
              h.salesOrderId !== existing.id &&
              h.equipmentId === equipmentId &&
              h.reservedFrom <= toDate &&
              h.reservedTo >= fromDate,
          );
          if (hardHit) return hardHit.referenceNo;

          const doHit = existingActiveDos.find((d) => {
            if (d.equipmentId !== equipmentId) return false;
            if (d.status === PrismaDoStatus.DELIVERED) return true;
            const dStart = d.startDate ?? d.deliveryDate;
            const dEnd = d.endDate ?? dStart;
            if (!dStart || !dEnd) return true;
            return dStart <= toDate && dEnd >= fromDate;
          });
          if (doHit) return `${doHit.doNo} (${doHit.salesOrder.soNo})`;

          const selfHit = selfAcquiredRanges.find(
            (r) =>
              r.equipmentId === equipmentId &&
              r.from <= toDate &&
              r.to >= fromDate,
          );
          if (selfHit) return `${existing.soNo} (baris lain)`;

          return null;
        };

        // 5. Partial Lock per Equipment Period row (Two-Layer Commercial Lock — NO Auto-Draft DO!)
        const nextPeriods: QuotationEquipmentPeriodDto[] = periods.map(
          (period, idx) => {
            const seqNo = period.sequence || idx + 1;
            const fromDate = period.startDate
              ? new Date(period.startDate)
              : existing.orderDate;
            const toDate = period.endDate
              ? new Date(period.endDate)
              : fromDate;

            if (!period.equipmentId) {
              pendingAssignmentCount += 1;
              return {
                ...period,
                equipmentId: undefined,
                equipmentCode: undefined,
                status: 'PENDING_UNIT_ASSIGNMENT',
                conflictNote: period.conflictNote,
              };
            }

            const matchedSoft = existingSofts.find(
              (s) =>
                s.equipmentId === period.equipmentId &&
                !wonSoftIds.has(s.id) &&
                !lostSoftIds.has(s.id),
            );
            const effFrom = matchedSoft ? matchedSoft.reservedFrom : fromDate;
            const effTo = matchedSoft ? matchedSoft.reservedTo : toDate;

            const conflictRef = findConflictRef(
              period.equipmentId,
              effFrom,
              effTo,
              matchedSoft?.id,
            );

            if (conflictRef) {
              // Graceful Nullification: keep SO confirmable, nullify unit & flag Pending Unit Assignment
              nullifiedSequences.add(seqNo);
              if (matchedSoft) lostSoftIds.add(matchedSoft.id);
              const unitLabel = period.equipmentCode || 'Unit terpilih';
              const msg = `Rekomendasi ${unitLabel} sudah terkunci oleh ${conflictRef} — pilih unit pengganti saat Create DO.`;
              conflictMessages.push(msg);
              pendingAssignmentCount += 1;
              return {
                ...period,
                equipmentId: undefined,
                equipmentCode: undefined,
                status: 'PENDING_UNIT_ASSIGNMENT',
                conflictNote: msg,
              };
            }

            // Free! Acquire HARD_BOOKING for this row
            selfAcquiredRanges.push({
              equipmentId: period.equipmentId,
              from: effFrom,
              to: effTo,
            });
            if (matchedSoft) {
              wonSoftIds.add(matchedSoft.id);
            } else {
              newHardBookingRows.push({
                equipmentId: period.equipmentId,
                quotationId: existing.quotationId,
                salesOrderId: existing.id,
                referenceNo: existing.soNo,
                customerName: existing.customer.name,
                projectName: existing.projectName,
                siteLocation: existing.siteLocation,
                marketingPic:
                  existing.salesPic?.fullName || existing.createdBy,
                allocationType: PrismaAllocationType.HARD_BOOKING,
                status: PrismaAllocationStatus.ACTIVE,
                reservedFrom: effFrom,
                reservedTo: effTo,
                expiresAt: null,
              });
            }
            rivalSoftReleases.push({
              excludeId: matchedSoft?.id,
              equipmentId: period.equipmentId,
              from: effFrom,
              to: effTo,
            });
            lockedCount += 1;
            return {
              ...period,
              status: 'HARD_BOOKED',
              conflictNote: undefined,
            };
          },
        );

        // Handle any remaining linked SOFT_BOOKINGs that were not tied to a period row
        for (const soft of existingSofts) {
          if (wonSoftIds.has(soft.id) || lostSoftIds.has(soft.id)) continue;
          const conflictRef = findConflictRef(
            soft.equipmentId,
            soft.reservedFrom,
            soft.reservedTo,
            soft.id,
          );
          if (conflictRef) {
            lostSoftIds.add(soft.id);
          } else {
            wonSoftIds.add(soft.id);
            selfAcquiredRanges.push({
              equipmentId: soft.equipmentId,
              from: soft.reservedFrom,
              to: soft.reservedTo,
            });
            rivalSoftReleases.push({
              excludeId: soft.id,
              equipmentId: soft.equipmentId,
              from: soft.reservedFrom,
              to: soft.reservedTo,
            });
            lockedCount += 1;
          }
        }

        // 6. Execute all lock & cleanup writes atomically (ZERO Auto-Draft DO created here!)
        const wonSoftArray = Array.from(wonSoftIds);
        const lostSoftArray = Array.from(lostSoftIds);
        const nullifiedSeqArray = Array.from(nullifiedSequences);

        await Promise.all([
          wonSoftArray.length > 0
            ? tx.opsEquipmentAllocation.updateMany({
                where: { id: { in: wonSoftArray } },
                data: {
                  salesOrderId: existing.id,
                  referenceNo: existing.soNo,
                  allocationType: PrismaAllocationType.HARD_BOOKING,
                  expiresAt: null,
                },
              })
            : Promise.resolve(),
          lostSoftArray.length > 0
            ? tx.opsEquipmentAllocation.updateMany({
                where: { id: { in: lostSoftArray } },
                data: {
                  status: PrismaAllocationStatus.RELEASED,
                  releaseReason: `Unit sudah terkunci oleh kontrak lain saat Confirm ${existing.soNo}`,
                  releasedBy: 'Auto-Booking Engine',
                },
              })
            : Promise.resolve(),
          newHardBookingRows.length > 0
            ? tx.opsEquipmentAllocation.createMany({ data: newHardBookingRows })
            : Promise.resolve(),
          nullifiedSeqArray.length > 0
            ? tx.comSalesOrderItem.updateMany({
                where: {
                  salesOrderId: existing.id,
                  sequenceNo: { in: nullifiedSeqArray },
                },
                data: { equipmentId: null },
              })
            : Promise.resolve(),
          ...rivalSoftReleases.map((rel) =>
            tx.opsEquipmentAllocation.updateMany({
              where: {
                ...(rel.excludeId ? { id: { not: rel.excludeId } } : {}),
                equipmentId: rel.equipmentId,
                status: PrismaAllocationStatus.ACTIVE,
                allocationType: PrismaAllocationType.SOFT_BOOKING,
                reservedFrom: { lte: rel.to },
                reservedTo: { gte: rel.from },
              },
              data: {
                status: PrismaAllocationStatus.RELEASED,
                releaseReason: `Superseded by Hard Booking ${existing.soNo}`,
                releasedBy: 'Auto-Booking Engine',
              },
            }),
          ),
        ]);

        const updatedSo = await tx.comSalesOrder.update({
          where: { id: existing.id },
          data: {
            status: PrismaSalesOrderStatus.CONFIRMED,
            equipmentPeriods: nextPeriods as unknown as Prisma.InputJsonValue,
            confirmedBy: actorName || 'Commercial Manager',
            confirmedAt: new Date(),
          },
          include: SO_INCLUDE,
        });

        return {
          confirmed: updatedSo,
          confirmSummary: {
            lockedCount,
            pendingAssignmentCount,
            conflictMessages,
          },
        };
      },
      { maxWait: 15000, timeout: 30000 },
    );

    return {
      ...this.mapToDto(confirmed),
      confirmSummary,
    };
  }

  private async findActiveOrThrow(id: string): Promise<SalesOrderWithRelations> {
    const record = await this.prisma.comSalesOrder.findFirst({
      where: { id, deletedAt: null },
      include: SO_INCLUDE,
    });
    if (!record) {
      throw new NotFoundException(
        `Sales Order dengan ID "${id}" tidak ditemukan.`,
      );
    }
    return record;
  }

  private mapToDto(record: SalesOrderWithRelations): SalesOrderDto {
    const rawPeriods = Array.isArray(record.equipmentPeriods)
      ? (record.equipmentPeriods as unknown as QuotationEquipmentPeriodDto[])
      : [];
    const rawResponsibilities = Array.isArray(record.responsibilities)
      ? (record.responsibilities as unknown as QuotationResponsibilityDto[])
      : [];

    return {
      id: record.id,
      soNo: record.soNo,
      quotationId: record.quotationId,
      customerId: record.customerId,
      customerCode: record.customer.code,
      customerName: record.customer.name,
      customerNpwp: record.customer.npwp,
      customerAddress: record.customer.address,
      salesPicId: record.salesPicId ?? null,
      salesPicName: record.salesPic?.fullName ?? '',
      salesPicEmail: record.salesPic?.email ?? '',
      picName: record.picName || record.customer.picName,
      customerPoNo: record.customerPoNo,
      projectName: record.projectName,
      siteLocation: record.siteLocation,
      pricelistLabel: record.pricelistLabel,
      orderDate: record.orderDate.toISOString().slice(0, 10),
      validUntil: record.validUntil.toISOString().slice(0, 10),
      paymentTerm: record.paymentTerm,
      workingType: record.workingType,
      budgetHours: record.budgetHours,
      budgetAmount: Number(record.budgetAmount),
      rentalScheme: record.rentalScheme as RentalScheme,
      status: record.status as SalesOrderStatus,
      subtotal: Number(record.subtotal),
      discountAmount: Number(record.discountAmount),
      dppAmount: Number(record.dppAmount),
      ppnRate: Number(record.ppnRate),
      ppnAmount: Number(record.ppnAmount),
      grandTotal: Number(record.grandTotal),
      notes: record.notes,
      equipmentPeriods: rawPeriods,
      responsibilities:
        rawResponsibilities.length > 0
          ? rawResponsibilities
          : DEFAULT_QUOTATION_RESPONSIBILITIES,
      uomId: record.uomId,
      uomCode: record.uomRef?.code ?? null,
      uomName: record.uomRef?.name ?? null,
      rateMultiplier: record.rateMultiplier,
      chargeRule: record.chargeRule as ChargeRule,
      workHoursMorning: Number(record.workHoursMorning),
      workHoursAfternoon: Number(record.workHoursAfternoon),
      workHoursEvening: Number(record.workHoursEvening),
      minWorkingHours: Number(record.minWorkingHours),
      startWorkingTime: record.startWorkingTime,
      endWorkingTime: record.endWorkingTime,
      equipmentRate: Number(record.equipmentRate),
      equipmentOtRate: Number(record.equipmentOtRate),
      operatorRate: Number(record.operatorRate),
      operatorOtRate: Number(record.operatorOtRate),
      createdBy: record.createdBy,
      confirmedBy: record.confirmedBy,
      confirmedAt: record.confirmedAt ? record.confirmedAt.toISOString() : null,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
      items: record.items.map((item) => ({
        id: item.id,
        sequenceNo: item.sequenceNo,
        productId: item.productId,
        productCode: item.product?.code ?? null,
        productName: item.product?.name ?? null,
        productRole: item.product?.productRole ?? null,
        productLabel:
          item.productLabel ||
          (item.product
            ? `${item.sequenceNo}. ${item.product.name}`
            : `${item.sequenceNo}. Equipment Rental`),
        incomeAccountCode: item.product?.incomeAccountCode ?? null,
        categoryId: item.categoryId,
        categoryName: item.category.name,
        categoryPhotoUrl: item.category.photoUrl,
        equipmentId: item.equipmentId,
        equipmentCode: item.equipment?.code ?? null,
        equipmentModel: item.equipment?.model ?? null,
        uom: item.uom as BillingUom,
        requiresTimesheet: item.requiresTimesheet,
        quantity: item.quantity,
        duration: item.duration,
        refHoursPerMonth: item.refHoursPerMonth,
        unitRate: Number(item.unitRate),
        overtimeRate: Number(item.overtimeRate),
        mobDemobFee: Number(item.mobDemobFee),
        lineSubtotal: Number(item.lineSubtotal),
      })),
      charges: record.charges.map((charge) => ({
        id: charge.id,
        chargeType: charge.chargeType as ChargeType,
        description: charge.description,
        quantity: charge.quantity,
        unitLabel: charge.unitLabel,
        unitRate: Number(charge.unitRate),
        lineSubtotal: Number(charge.lineSubtotal),
      })),
      deliveryOrderCount: record.deliveryOrders.length,
      timesheetCount: record.timesheets.length,
      invoiceCount: record.invoices.length,
    };
  }
}

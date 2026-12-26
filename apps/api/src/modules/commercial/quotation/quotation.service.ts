import {
  calculateQuotationChargeSubtotal,
  calculateQuotationLineSubtotal,
  calculateQuotationTotals,
  DEFAULT_QUOTATION_RESPONSIBILITIES,
  type BillingUom,
  type ChargeRule,
  type ChargeType,
  type QuotationDto,
  type QuotationEquipmentPeriodDto,
  type QuotationResponsibilityDto,
  type QuotationStatus,
  type RentalScheme,
} from '@apexfleet/shared-types';
import {
  BadRequestException,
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
  BillingUom as PrismaBillingUom,
  ChargeRule as PrismaChargeRule,
  ChargeType as PrismaChargeType,
  Prisma,
  QuotationStatus as PrismaQuotationStatus,
  RentalScheme as PrismaRentalScheme,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  CreateQuotationDto,
  UpdateQuotationDto,
} from './dto/quotation.dto';

const QUOTATION_INCLUDE = {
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
};

type QuotationWithRelations = Prisma.ComQuotationGetPayload<{
  include: typeof QUOTATION_INCLUDE;
}>;

@Injectable()
export class QuotationService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(forwardRef(() => ApprovalService))
    private readonly approvalService?: ApprovalService,
  ) {}

  async findAll(actor?: AuthenticatedUser): Promise<QuotationDto[]> {
    const ownOnly = isUserOwnScoped(actor, 'quotations');
    const [records, resolveApproval] = await Promise.all([
      this.prisma.comQuotation.findMany({
        where: {
          deletedAt: null,
          ...(ownOnly && actor ? { salesPicId: actor.id } : {}),
        },
        include: QUOTATION_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
      this.approvalService
        ? this.approvalService.buildModuleApprovalStateResolver(
            'QUOTATION',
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
  ): Promise<QuotationDto> {
    const [record, approvalState] = await Promise.all([
      this.findActiveOrThrow(id),
      this.approvalService
        ? this.approvalService.getDocumentApprovalStateSafe(
            'QUOTATION',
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
    dto: CreateQuotationDto,
    actor?: AuthenticatedUser,
  ): Promise<QuotationDto> {
    const customer = await this.findCustomerOrThrow(dto.customerId);
    const quotationNo = await this.generateNextQuotationNumber(
      dto.rentalScheme,
      customer.code,
    );

    const ppnRate = dto.ppnRate ?? 11;
    const chargesInput = dto.charges ?? [];
    const totals = calculateQuotationTotals(
      dto.items,
      dto.discountAmount ?? 0,
      ppnRate,
      chargesInput,
    );
    const defaultRequiresTs = dto.rentalScheme === 'WET';

    const created = await this.prisma.comQuotation.create({
      data: {
        quotationNo,
        customerId: dto.customerId,
        salesPicId: actor?.id ?? null,
        picName: dto.picName?.trim() || customer.picName || '',
        projectName: dto.projectName.trim(),
        siteLocation: dto.siteLocation.trim(),
        salesOrderRef: dto.salesOrderRef?.trim() ?? '',
        pricelistLabel:
          dto.pricelistLabel?.trim() || 'Public Pricelist (IDR)',
        quotationDate: dto.quotationDate
          ? new Date(dto.quotationDate)
          : new Date(),
        validUntil: new Date(dto.validUntil),
        paymentTerm:
          dto.paymentTerm?.trim() ||
          `${customer.paymentTermsDays} Days from BAP invoice issuing date`,
        workingType:
          dto.workingType?.trim() || 'Lifting & Heavy Equipment Service',
        budgetHours: dto.budgetHours ?? 0,
        budgetAmount: dto.budgetAmount ?? 0,
        rentalScheme: dto.rentalScheme as PrismaRentalScheme,
        status: PrismaQuotationStatus.DRAFT,
        subtotal: totals.subtotal,
        discountAmount: totals.discountAmount,
        dppAmount: totals.dppAmount,
        ppnRate,
        ppnAmount: totals.ppnAmount,
        grandTotal: totals.grandTotal,
        notes: dto.notes?.trim() ?? '',
        equipmentPeriods: (dto.equipmentPeriods ??
          []) as unknown as Prisma.InputJsonValue,
        responsibilities: (dto.responsibilities?.length
          ? dto.responsibilities
          : DEFAULT_QUOTATION_RESPONSIBILITIES) as unknown as Prisma.InputJsonValue,
        uomId: dto.uomId || null,
        rateMultiplier: dto.rateMultiplier ?? 200,
        chargeRule: (dto.chargeRule ??
          (dto.rentalScheme === 'DRY'
            ? 'FIXED'
            : 'ACTUAL_HOURS')) as PrismaChargeRule,
        workHoursMorning: dto.workHoursMorning ?? 4,
        workHoursAfternoon: dto.workHoursAfternoon ?? 4,
        workHoursEvening: dto.workHoursEvening ?? 0,
        minWorkingHours: dto.minWorkingHours ?? 8,
        startWorkingTime: dto.startWorkingTime?.trim() || '08:00',
        endWorkingTime: dto.endWorkingTime?.trim() || '16:00',
        equipmentRate: dto.equipmentRate ?? 0,
        equipmentOtRate: dto.equipmentOtRate ?? 0,
        operatorRate: dto.rentalScheme === 'DRY' ? 0 : (dto.operatorRate ?? 0),
        operatorOtRate:
          dto.rentalScheme === 'DRY' ? 0 : (dto.operatorOtRate ?? 0),
        createdBy: actor?.fullName || 'System',
        items: {
          createMany: {
            data: dto.items.map((item) => ({
              sequenceNo: item.sequenceNo ?? 1,
              productId: item.productId || null,
              productLabel: item.productLabel?.trim() ?? '',
              categoryId: item.categoryId,
              equipmentId: item.equipmentId || null,
              uom: item.uom as PrismaBillingUom,
              requiresTimesheet: item.requiresTimesheet ?? defaultRequiresTs,
              quantity: item.quantity,
              duration: item.duration,
              refHoursPerMonth: item.refHoursPerMonth ?? 200,
              unitRate: item.unitRate,
              overtimeRate: item.overtimeRate ?? 0,
              mobDemobFee: item.mobDemobFee ?? 0,
              lineSubtotal: calculateQuotationLineSubtotal(item),
            })),
          },
        },
        ...(chargesInput.length > 0
          ? {
              charges: {
                createMany: {
                  data: chargesInput.map((charge) => ({
                    chargeType: charge.chargeType as PrismaChargeType,
                    description: charge.description.trim(),
                    quantity: charge.quantity,
                    unitLabel: charge.unitLabel?.trim() || 'Unit',
                    unitRate: charge.unitRate,
                    lineSubtotal: calculateQuotationChargeSubtotal(charge),
                  })),
                },
              },
            }
          : {}),
      },
      include: QUOTATION_INCLUDE,
    });

    return this.mapToDto(created);
  }

  async update(
    id: string,
    dto: UpdateQuotationDto,
    actor?: AuthenticatedUser,
  ): Promise<QuotationDto> {
    const existing = await this.findActiveOrThrow(id);
    if (
      isUserOwnScoped(actor, 'quotations') &&
      existing.salesPicId !== actor!.id
    ) {
      throw new ForbiddenException(
        'Akses ditolak: Role Anda berada pada mode See Own Leads dan tidak dapat mengubah Quotation milik Sales PIC lain.',
      );
    }
    if (
      existing.status !== PrismaQuotationStatus.DRAFT &&
      existing.status !== PrismaQuotationStatus.REJECTED
    ) {
      throw new BadRequestException(
        'Hanya Quotation berstatus DRAFT atau REJECTED yang dapat diedit.',
      );
    }

    if (dto.customerId) {
      await this.findCustomerOrThrow(dto.customerId);
    }

    const nextItems =
      dto.items ??
      existing.items.map((item) => ({
        categoryId: item.categoryId,
        equipmentId: item.equipmentId,
        uom: item.uom as BillingUom,
        quantity: item.quantity,
        duration: item.duration,
        refHoursPerMonth: item.refHoursPerMonth,
        unitRate: Number(item.unitRate),
        overtimeRate: Number(item.overtimeRate),
        mobDemobFee: Number(item.mobDemobFee),
      }));

    const nextCharges =
      dto.charges ??
      existing.charges.map((c) => ({
        chargeType: c.chargeType as ChargeType,
        description: c.description,
        quantity: c.quantity,
        unitLabel: c.unitLabel,
        unitRate: Number(c.unitRate),
      }));

    const nextScheme = (dto.rentalScheme ?? existing.rentalScheme) as RentalScheme;
    const defaultRequiresTs = nextScheme === 'WET';
    const nextDiscount = dto.discountAmount ?? Number(existing.discountAmount);
    const nextPpnRate = dto.ppnRate ?? Number(existing.ppnRate);
    const totals = calculateQuotationTotals(
      nextItems,
      nextDiscount,
      nextPpnRate,
      nextCharges,
    );

    const nextQuotationNo =
      dto.rentalScheme &&
      dto.rentalScheme !== (existing.rentalScheme as RentalScheme) &&
      (existing.quotationNo.startsWith('WET-') ||
        existing.quotationNo.startsWith('DRY-'))
        ? `${dto.rentalScheme}${existing.quotationNo.slice(3)}`
        : undefined;

    const updated = await this.prisma.$transaction(
      async (tx) => {
        await Promise.all([
          dto.items
            ? tx.comQuotationItem.deleteMany({ where: { quotationId: id } })
            : Promise.resolve(),
          dto.charges
            ? tx.comQuotationCharge.deleteMany({ where: { quotationId: id } })
            : Promise.resolve(),
        ]);

        return tx.comQuotation.update({
          where: { id },
          data: {
            ...(nextQuotationNo ? { quotationNo: nextQuotationNo } : {}),
            ...(dto.customerId ? { customerId: dto.customerId } : {}),
            ...(dto.picName !== undefined ? { picName: dto.picName.trim() } : {}),
            ...(dto.projectName !== undefined
              ? { projectName: dto.projectName.trim() }
              : {}),
            ...(dto.siteLocation !== undefined
              ? { siteLocation: dto.siteLocation.trim() }
              : {}),
            ...(dto.salesOrderRef !== undefined
              ? { salesOrderRef: dto.salesOrderRef.trim() }
              : {}),
            ...(dto.pricelistLabel !== undefined
              ? { pricelistLabel: dto.pricelistLabel.trim() }
              : {}),
            ...(dto.quotationDate
              ? { quotationDate: new Date(dto.quotationDate) }
              : {}),
            ...(dto.validUntil ? { validUntil: new Date(dto.validUntil) } : {}),
            ...(dto.paymentTerm !== undefined
              ? { paymentTerm: dto.paymentTerm.trim() }
              : {}),
            ...(dto.workingType !== undefined
              ? { workingType: dto.workingType.trim() }
              : {}),
            ...(dto.budgetHours !== undefined
              ? { budgetHours: dto.budgetHours }
              : {}),
            ...(dto.budgetAmount !== undefined
              ? { budgetAmount: dto.budgetAmount }
              : {}),
            ...(dto.rentalScheme
              ? { rentalScheme: dto.rentalScheme as PrismaRentalScheme }
              : {}),
            ...(dto.notes !== undefined ? { notes: dto.notes.trim() } : {}),
            ...(dto.equipmentPeriods !== undefined
              ? {
                  equipmentPeriods:
                    dto.equipmentPeriods as unknown as Prisma.InputJsonValue,
                }
              : {}),
            ...(dto.responsibilities !== undefined
              ? {
                  responsibilities:
                    dto.responsibilities as unknown as Prisma.InputJsonValue,
                }
              : {}),
            ...(dto.uomId !== undefined ? { uomId: dto.uomId || null } : {}),
            ...(dto.rateMultiplier !== undefined
              ? { rateMultiplier: dto.rateMultiplier }
              : {}),
            ...(dto.chargeRule
              ? { chargeRule: dto.chargeRule as PrismaChargeRule }
              : {}),
            ...(dto.workHoursMorning !== undefined
              ? { workHoursMorning: dto.workHoursMorning }
              : {}),
            ...(dto.workHoursAfternoon !== undefined
              ? { workHoursAfternoon: dto.workHoursAfternoon }
              : {}),
            ...(dto.workHoursEvening !== undefined
              ? { workHoursEvening: dto.workHoursEvening }
              : {}),
            ...(dto.minWorkingHours !== undefined
              ? { minWorkingHours: dto.minWorkingHours }
              : {}),
            ...(dto.startWorkingTime !== undefined
              ? { startWorkingTime: dto.startWorkingTime.trim() }
              : {}),
            ...(dto.endWorkingTime !== undefined
              ? { endWorkingTime: dto.endWorkingTime.trim() }
              : {}),
            ...(dto.equipmentRate !== undefined
              ? { equipmentRate: dto.equipmentRate }
              : {}),
            ...(dto.equipmentOtRate !== undefined
              ? { equipmentOtRate: dto.equipmentOtRate }
              : {}),
            ...(nextScheme === 'DRY'
              ? { operatorRate: 0, operatorOtRate: 0 }
              : {
                  ...(dto.operatorRate !== undefined
                    ? { operatorRate: dto.operatorRate }
                    : {}),
                  ...(dto.operatorOtRate !== undefined
                    ? { operatorOtRate: dto.operatorOtRate }
                    : {}),
                }),
            status: PrismaQuotationStatus.DRAFT,
            subtotal: totals.subtotal,
            discountAmount: totals.discountAmount,
            dppAmount: totals.dppAmount,
            ppnRate: nextPpnRate,
            ppnAmount: totals.ppnAmount,
            grandTotal: totals.grandTotal,
            ...(dto.items && dto.items.length > 0
              ? {
                  items: {
                    createMany: {
                      data: dto.items.map((item) => ({
                        sequenceNo: item.sequenceNo ?? 1,
                        productId: item.productId || null,
                        productLabel: item.productLabel?.trim() ?? '',
                        categoryId: item.categoryId,
                        equipmentId: item.equipmentId || null,
                        uom: item.uom as PrismaBillingUom,
                        requiresTimesheet:
                          item.requiresTimesheet ?? defaultRequiresTs,
                        quantity: item.quantity,
                        duration: item.duration,
                        refHoursPerMonth: item.refHoursPerMonth ?? 200,
                        unitRate: item.unitRate,
                        overtimeRate: item.overtimeRate ?? 0,
                        mobDemobFee: item.mobDemobFee ?? 0,
                        lineSubtotal: calculateQuotationLineSubtotal(item),
                      })),
                    },
                  },
                }
              : {}),
            ...(dto.charges && dto.charges.length > 0
              ? {
                  charges: {
                    createMany: {
                      data: dto.charges.map((charge) => ({
                        chargeType: charge.chargeType as PrismaChargeType,
                        description: charge.description.trim(),
                        quantity: charge.quantity,
                        unitLabel: charge.unitLabel?.trim() || 'Unit',
                        unitRate: charge.unitRate,
                        lineSubtotal: calculateQuotationChargeSubtotal(charge),
                      })),
                    },
                  },
                }
              : {}),
          },
          include: QUOTATION_INCLUDE,
        });
      },
      { maxWait: 15000, timeout: 30000 },
    );

    return this.mapToDto(updated);
  }

  async submitForApproval(
    id: string,
    actor?: AuthenticatedUser,
  ): Promise<QuotationDto> {
    const existing = await this.findActiveOrThrow(id);
    if (
      isUserOwnScoped(actor, 'quotations') &&
      existing.salesPicId !== actor!.id
    ) {
      throw new ForbiddenException(
        'Akses ditolak: Anda hanya dapat mengajukan approval untuk Quotation milik Anda sendiri.',
      );
    }
    if (
      existing.status !== PrismaQuotationStatus.DRAFT &&
      existing.status !== PrismaQuotationStatus.REJECTED
    ) {
      throw new BadRequestException(
        'Hanya Quotation DRAFT/REJECTED yang dapat diajukan approval.',
      );
    }

    const updated = await this.prisma.comQuotation.update({
      where: { id },
      data: { status: PrismaQuotationStatus.PENDING_APPROVAL },
      include: QUOTATION_INCLUDE,
    });
    return this.mapToDto(updated);
  }

  async approve(
    id: string,
    actorName?: string,
    bypassMatrixGuard = false,
  ): Promise<QuotationDto> {
    if (!bypassMatrixGuard) {
      const cfg = await this.prisma.sysApprovalConfig.findUnique({
        where: { module: 'QUOTATION' },
        select: { isActive: true, steps: { select: { id: true } } },
      });
      if (cfg?.isActive && cfg.steps.length > 0) {
        throw new BadRequestException(
          'Matrix Approval Quotation aktif. Gunakan alur persetujuan berjenjang pada panel Approval Workflow.',
        );
      }
    }
    const existing = await this.findActiveOrThrow(id);
    if (existing.status !== PrismaQuotationStatus.PENDING_APPROVAL) {
      throw new BadRequestException(
        'Hanya Quotation PENDING_APPROVAL yang dapat disetujui.',
      );
    }

    const updated = await this.prisma.comQuotation.update({
      where: { id },
      data: {
        status: PrismaQuotationStatus.APPROVED,
        approvedBy: actorName || 'Commercial Manager',
        approvedAt: new Date(),
      },
      include: QUOTATION_INCLUDE,
    });
    return this.mapToDto(updated);
  }

  async reject(id: string): Promise<QuotationDto> {
    const existing = await this.findActiveOrThrow(id);
    if (existing.status !== PrismaQuotationStatus.PENDING_APPROVAL) {
      throw new BadRequestException(
        'Hanya Quotation PENDING_APPROVAL yang dapat ditolak.',
      );
    }

    const updated = await this.prisma.comQuotation.update({
      where: { id },
      data: {
        status: PrismaQuotationStatus.REJECTED,
        approvedBy: null,
        approvedAt: null,
      },
      include: QUOTATION_INCLUDE,
    });
    return this.mapToDto(updated);
  }

  async softDelete(
    id: string,
    actor?: AuthenticatedUser,
  ): Promise<{ id: string; quotationNo: string; deletedAt: string }> {
    const existing = await this.findActiveOrThrow(id);
    if (
      isUserOwnScoped(actor, 'quotations') &&
      existing.salesPicId !== actor!.id
    ) {
      throw new ForbiddenException(
        'Akses ditolak: Role Anda berada pada mode See Own Leads dan tidak dapat menghapus Quotation milik Sales PIC lain.',
      );
    }
    if (existing.status === PrismaQuotationStatus.APPROVED) {
      throw new BadRequestException(
        'Quotation yang sudah APPROVED tidak dapat dihapus.',
      );
    }

    const now = new Date();
    await this.prisma.comQuotation.update({
      where: { id },
      data: {
        deletedAt: now,
        quotationNo: `${existing.quotationNo}__DEL_${now.getTime().toString().slice(-6)}`,
      },
    });
    return {
      id: existing.id,
      quotationNo: existing.quotationNo,
      deletedAt: now.toISOString(),
    };
  }

  private async findActiveOrThrow(id: string): Promise<QuotationWithRelations> {
    const record = await this.prisma.comQuotation.findFirst({
      where: { id, deletedAt: null },
      include: QUOTATION_INCLUDE,
    });
    if (!record) {
      throw new NotFoundException(
        `Quotation dengan ID "${id}" tidak ditemukan.`,
      );
    }
    return record;
  }

  private async findCustomerOrThrow(customerId: string) {
    const customer = await this.prisma.mstParty.findFirst({
      where: { id: customerId, deletedAt: null },
      select: { id: true, code: true, picName: true, paymentTermsDays: true },
    });
    if (!customer) {
      throw new BadRequestException('Customer tidak ditemukan.');
    }
    return customer;
  }

  /**
   * Generates quotation number in format {WET|DRY}-{SEQ3}-{CUST3}-{MM}, e.g. WET-001-001-12.
   */
  private async generateNextQuotationNumber(
    rentalScheme: RentalScheme,
    customerCode: string,
  ): Promise<string> {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const digitsOnly = customerCode.replace(/\D/g, '');
    const custSegment = (digitsOnly || '001').slice(-3).padStart(3, '0');
    const prefix = `${rentalScheme}-`;

    const existingCount = await this.prisma.comQuotation.count({
      where: { quotationNo: { startsWith: prefix } },
    });

    let seq = existingCount + 1;
    let candidate = `${rentalScheme}-${String(seq).padStart(3, '0')}-${custSegment}-${month}`;

    while (
      await this.prisma.comQuotation.findUnique({
        where: { quotationNo: candidate },
        select: { id: true },
      })
    ) {
      seq += 1;
      candidate = `${rentalScheme}-${String(seq).padStart(3, '0')}-${custSegment}-${month}`;
    }

    return candidate;
  }

  private mapToDto(record: QuotationWithRelations): QuotationDto {
    const rawPeriods = Array.isArray(record.equipmentPeriods)
      ? (record.equipmentPeriods as unknown as QuotationEquipmentPeriodDto[])
      : [];
    const rawResponsibilities = Array.isArray(record.responsibilities)
      ? (record.responsibilities as unknown as QuotationResponsibilityDto[])
      : [];

    return {
      id: record.id,
      quotationNo: record.quotationNo,
      customerId: record.customerId,
      customerCode: record.customer.code,
      customerName: record.customer.name,
      customerNpwp: record.customer.npwp,
      customerAddress: record.customer.address,
      salesPicId: record.salesPicId ?? null,
      salesPicName: record.salesPic?.fullName ?? '',
      salesPicEmail: record.salesPic?.email ?? '',
      picName: record.picName || record.customer.picName,
      projectName: record.projectName,
      siteLocation: record.siteLocation,
      salesOrderRef: record.salesOrderRef,
      pricelistLabel: record.pricelistLabel,
      quotationDate: record.quotationDate.toISOString().slice(0, 10),
      validUntil: record.validUntil.toISOString().slice(0, 10),
      paymentTerm: record.paymentTerm,
      workingType: record.workingType,
      budgetHours: record.budgetHours,
      budgetAmount: Number(record.budgetAmount),
      rentalScheme: record.rentalScheme as RentalScheme,
      status: record.status as QuotationStatus,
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
      approvedBy: record.approvedBy,
      approvedAt: record.approvedAt ? record.approvedAt.toISOString() : null,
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
    };
  }
}

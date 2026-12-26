import {
  calculateDailyTimesheetLine,
  calculateTimesheetSummary,
  deriveHourlyRateFromContract,
  type ChargeRule,
  type SplitHourlyRates,
  type TimesheetHeaderDto,
  type TimesheetStatus,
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
  BillingUom as PrismaBillingUom,
  DeliveryOrderStatus as PrismaDoStatus,
  Prisma,
  ProductRole as PrismaProductRole,
  TimesheetStatus as PrismaTsStatus,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  ExtendTimesheetDto,
  GenerateTimesheetDto,
  UpdateTimesheetDto,
} from './dto/timesheet.dto';

const TS_INCLUDE = {
  deliveryOrder: true,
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
  lines: {
    orderBy: { workDate: 'asc' as const },
  },
};

type TimesheetWithRelations = Prisma.OpsTimesheetHeaderGetPayload<{
  include: typeof TS_INCLUDE;
}>;

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function buildCalendarDates(startIso: string, endIso: string): Date[] {
  const start = new Date(`${startIso.slice(0, 10)}T00:00:00.000Z`);
  const end = new Date(`${endIso.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new BadRequestException('Format tanggal tidak valid.');
  }
  if (end < start) {
    throw new BadRequestException(
      'End Date tidak boleh lebih awal dari Start Date.',
    );
  }
  const diffDays = Math.round(
    (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
  );
  if (diffDays > 62) {
    throw new BadRequestException(
      'Periode 1 Timesheet maksimal 62 hari agar tetap rapi per siklus penagihan bulanan.',
    );
  }
  const dates: Date[] = [];
  for (let i = 0; i <= diffDays; i += 1) {
    dates.push(new Date(start.getTime() + i * 24 * 60 * 60 * 1000));
  }
  return dates;
}

@Injectable()
export class TimesheetService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(forwardRef(() => ApprovalService))
    private readonly approvalService?: ApprovalService,
  ) {}

  async findAll(actor?: AuthenticatedUser): Promise<TimesheetHeaderDto[]> {
    const ownOnly = isUserOwnScoped(actor, 'timesheets');
    const [records, resolveApproval] = await Promise.all([
      this.prisma.opsTimesheetHeader.findMany({
        where: {
          deletedAt: null,
          ...(ownOnly && actor
            ? { salesOrder: { salesPicId: actor.id } }
            : {}),
        },
        include: TS_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
      this.approvalService
        ? this.approvalService.buildModuleApprovalStateResolver(
            'TIMESHEET',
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
  ): Promise<TimesheetHeaderDto> {
    const [record, approvalState] = await Promise.all([
      this.findActiveOrThrow(id),
      this.approvalService
        ? this.approvalService.getDocumentApprovalStateSafe(
            'TIMESHEET',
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
   * Generates a new Monthly Timesheet (TS00001) from a DELIVERED/RETURNED Delivery Order + Read-Only SO:
   * 1. Enforces Anti-Overlap Date Validation per DO (no calendar day can be billed twice).
   * 2. Pulls 4 Split Hourly Rates from SO Order Lines for that DO's sequenceNo (fallback: SO Other Information).
   * 3. Auto-generates all calendar rows from startDate..endDate (optionally pre-filling Mon-Sat with Morning+Afternoon).
   */
  async generate(
    dto: GenerateTimesheetDto,
    actor?: AuthenticatedUser,
  ): Promise<TimesheetHeaderDto> {
    const deliveryOrder = await this.prisma.opsDeliveryOrder.findFirst({
      where: { id: dto.deliveryOrderId, deletedAt: null },
      include: {
        salesOrder: {
          include: {
            customer: true,
            items: {
              include: { product: true },
            },
          },
        },
        equipment: true,
      },
    });

    if (!deliveryOrder) {
      throw new NotFoundException('Delivery Order tidak ditemukan.');
    }
    if (
      isUserOwnScoped(actor, 'timesheets') &&
      deliveryOrder.salesOrder.salesPicId !== actor!.id
    ) {
      throw new ForbiddenException(
        'Akses ditolak: Anda hanya dapat membuat Timesheet untuk Delivery Order milik Anda sendiri (Mode Own Leads).',
      );
    }
    if (
      deliveryOrder.status !== PrismaDoStatus.DELIVERED &&
      deliveryOrder.status !== PrismaDoStatus.RETURNED
    ) {
      throw new BadRequestException(
        'Timesheet hanya dapat dibuat untuk Delivery Order berstatus DELIVERED atau RETURNED.',
      );
    }
    if (deliveryOrder.salesOrder.rentalScheme === 'DRY') {
      throw new BadRequestException(
        `Sales Order ${deliveryOrder.salesOrder.soNo} menggunakan skema DRY Rental dan tidak memerlukan Timesheet. Penagihan sewa DRY dilakukan langsung melalui menu Sales Invoices.`,
      );
    }

    const dates = buildCalendarDates(dto.startDate, dto.endDate);
    const startDate = dates[0];
    const endDate = dates[dates.length - 1];

    await this.assertNoDateOverlap({
      deliveryOrderId: deliveryOrder.id,
      doNo: deliveryOrder.doNo,
      startDate,
      endDate,
    });

    const so = deliveryOrder.salesOrder;
    const rentalScheme = so.rentalScheme as 'WET' | 'DRY';
    const rateMultiplier = Math.max(1, so.rateMultiplier || 200);
    const chargeRule = so.chargeRule as ChargeRule;
    const workMorning = Number(so.workHoursMorning);
    const workAfternoon = Number(so.workHoursAfternoon);
    const workEvening = Number(so.workHoursEvening);
    const minWorkingHours = Number(so.minWorkingHours);

    // Resolve 4 Split Hourly Rates from SO Order Lines for this specific Equipment Sequence (Single Source of Truth)
    const seqItems = so.items.filter(
      (item) => item.sequenceNo === deliveryOrder.sequenceNo,
    );
    const eqRentLine = seqItems.find(
      (i) => i.product?.productRole === PrismaProductRole.EQUIPMENT_RENTAL,
    );
    const eqOtLine = seqItems.find(
      (i) => i.product?.productRole === PrismaProductRole.EQUIPMENT_OT,
    );
    const opRateLine = seqItems.find(
      (i) => i.product?.productRole === PrismaProductRole.OPERATOR_RATE,
    );
    const opOtLine = seqItems.find(
      (i) => i.product?.productRole === PrismaProductRole.OPERATOR_OT,
    );

    const eqRateFromLine = eqRentLine
      ? eqRentLine.uom === PrismaBillingUom.HOURS
        ? Number(eqRentLine.unitRate)
        : deriveHourlyRateFromContract(
            Number(eqRentLine.unitRate),
            rateMultiplier,
          )
      : 0;
    const eqRate =
      eqRateFromLine > 0 ? eqRateFromLine : Number(so.equipmentRate);
    const eqOtRate =
      (eqOtLine ? Number(eqOtLine.unitRate) : 0) ||
      Number(so.equipmentOtRate) ||
      eqRate;
    const opRate =
      rentalScheme === 'DRY'
        ? 0
        : (opRateLine ? Number(opRateLine.unitRate) : 0) ||
          Number(so.operatorRate);
    const opOtRate =
      rentalScheme === 'DRY'
        ? 0
        : (opOtLine ? Number(opOtLine.unitRate) : 0) ||
          Number(so.operatorOtRate) ||
          opRate;

    const rates: SplitHourlyRates = {
      equipmentRate: eqRate,
      equipmentOtRate: eqOtRate,
      operatorRate: opRate,
      operatorOtRate: opOtRate,
    };

    const generatedLines = dates.map((d) => {
      const dow = d.getUTCDay();
      const isSunday = dow === 0;
      const shouldFill = Boolean(dto.autoFillWeekdays) && !isSunday;
      const morningHours = shouldFill ? workMorning : 0;
      const afternoonHours = shouldFill ? workAfternoon : 0;
      const eveningHours = shouldFill ? workEvening : 0;
      const overtimeHours = 0;

      const calc = calculateDailyTimesheetLine({
        isSunday,
        morningHours,
        afternoonHours,
        eveningHours,
        overtimeHours,
        minWorkingHours,
        rates,
        rentalScheme,
      });

      return {
        workDate: d,
        dayName: DAY_NAMES[dow],
        isSunday,
        dailySlipRef: '',
        morningHours,
        afternoonHours,
        eveningHours,
        overtimeHours,
        ...calc,
      };
    });

    const summary = calculateTimesheetSummary({
      lines: generatedLines,
      chargeRule,
      rateMultiplier,
      rates,
      rentalScheme,
    });

    const tsNo = await this.generateNextTsNumber();

    const created = await this.prisma.opsTimesheetHeader.create({
      data: {
        tsNo,
        deliveryOrderId: deliveryOrder.id,
        salesOrderId: so.id,
        equipmentId: deliveryOrder.equipmentId,
        sequenceNo: deliveryOrder.sequenceNo,
        startDate,
        endDate,
        operatorName: dto.operatorName?.trim() || deliveryOrder.operatorName,
        employeeTitle: dto.employeeTitle?.trim() || 'Operator Alat Berat',
        timesheetRef: dto.timesheetRef?.trim() ?? '',
        mobDemobChecked:
          deliveryOrder.chargeMobOnDelivery || deliveryOrder.chargeDemobOnReturn,
        collectedDailyCount: 0,
        inputtedDailyCount: summary.inputtedDailyCount,
        poSubmitted: Boolean(so.customerPoNo),
        status: PrismaTsStatus.DRAFT,
        chargeRule: so.chargeRule,
        rateMultiplier,
        workHoursMorning: workMorning,
        workHoursAfternoon: workAfternoon,
        workHoursEvening: workEvening,
        minWorkingHours,
        equipmentRate: eqRate,
        equipmentOtRate: eqOtRate,
        operatorRate: opRate,
        operatorOtRate: opOtRate,
        totalMorning: summary.totalMorning,
        totalAfternoon: summary.totalAfternoon,
        totalEvening: summary.totalEvening,
        totalNormalHours: summary.totalNormalHours,
        totalOvertimeHours: summary.totalOvertimeHours,
        totalHours: summary.totalHours,
        billableNormalHours: summary.billableNormalHours,
        amountNormal: summary.amountNormal,
        amountOvertime: summary.amountOvertime,
        amountTotal: summary.amountTotal,
        equipmentRevenueAmount: summary.equipmentRevenueAmount,
        operatorRevenueAmount: summary.operatorRevenueAmount,
        createdBy: actor?.fullName || 'Marketing Admin',
        lines: {
          createMany: {
            data: generatedLines,
          },
        },
      },
      include: TS_INCLUDE,
    });

    return this.mapToDto(created);
  }

  async update(
    id: string,
    dto: UpdateTimesheetDto,
    actor?: AuthenticatedUser,
  ): Promise<TimesheetHeaderDto> {
    const existing = await this.findActiveOrThrow(id);
    if (
      isUserOwnScoped(actor, 'timesheets') &&
      existing.salesOrder.salesPicId !== actor!.id
    ) {
      throw new ForbiddenException(
        'Akses ditolak: Role Anda berada pada mode See Own Leads dan tidak dapat mengubah Timesheet milik Sales PIC lain.',
      );
    }
    if (existing.status !== PrismaTsStatus.DRAFT) {
      throw new BadRequestException(
        'Hanya Timesheet berstatus DRAFT yang dapat diedit.',
      );
    }

    const rentalScheme = existing.salesOrder.rentalScheme as 'WET' | 'DRY';
    const rates: SplitHourlyRates = {
      equipmentRate: Number(existing.equipmentRate),
      equipmentOtRate: Number(existing.equipmentOtRate),
      operatorRate: Number(existing.operatorRate),
      operatorOtRate: Number(existing.operatorOtRate),
    };
    const minWorkingHours = Number(existing.minWorkingHours);

    const nextLinesData = dto.lines
      ? dto.lines.map((line) => {
          const d = new Date(`${line.workDate.slice(0, 10)}T00:00:00.000Z`);
          const dow = d.getUTCDay();
          const isSunday = dow === 0;
          const calc = calculateDailyTimesheetLine({
            isSunday,
            morningHours: line.morningHours,
            afternoonHours: line.afternoonHours,
            eveningHours: line.eveningHours,
            overtimeHours: line.overtimeHours,
            minWorkingHours,
            rates,
            rentalScheme,
          });
          return {
            workDate: d,
            dayName: DAY_NAMES[dow],
            isSunday,
            dailySlipRef: line.dailySlipRef?.trim() ?? '',
            morningHours: line.morningHours,
            afternoonHours: line.afternoonHours,
            eveningHours: line.eveningHours,
            overtimeHours: line.overtimeHours,
            ...calc,
          };
        })
      : existing.lines.map((l) => ({
          workDate: l.workDate,
          dayName: l.dayName,
          isSunday: l.isSunday,
          dailySlipRef: l.dailySlipRef,
          morningHours: Number(l.morningHours),
          afternoonHours: Number(l.afternoonHours),
          eveningHours: Number(l.eveningHours),
          overtimeHours: Number(l.overtimeHours),
          totalNormalHours: Number(l.totalNormalHours),
          totalOvertimeHours: Number(l.totalOvertimeHours),
          totalHours: Number(l.totalHours),
          amountNormal: Number(l.amountNormal),
          amountOvertime: Number(l.amountOvertime),
        }));

    const summary = calculateTimesheetSummary({
      lines: nextLinesData,
      chargeRule: existing.chargeRule as ChargeRule,
      rateMultiplier: existing.rateMultiplier,
      rates,
      rentalScheme,
    });

    const updated = await this.prisma.$transaction(
      async (tx) => {
        if (dto.lines) {
          await tx.opsTimesheetDailyLine.deleteMany({
            where: { timesheetId: id },
          });
        }

        return tx.opsTimesheetHeader.update({
          where: { id },
          data: {
            ...(dto.operatorName !== undefined
              ? { operatorName: dto.operatorName.trim() }
              : {}),
            ...(dto.employeeTitle !== undefined
              ? { employeeTitle: dto.employeeTitle.trim() }
              : {}),
            ...(dto.timesheetRef !== undefined
              ? { timesheetRef: dto.timesheetRef.trim() }
              : {}),
            ...(dto.mobDemobChecked !== undefined
              ? { mobDemobChecked: dto.mobDemobChecked }
              : {}),
            ...(dto.collectedDailyCount !== undefined
              ? { collectedDailyCount: dto.collectedDailyCount }
              : {}),
            ...(dto.poSubmitted !== undefined
              ? { poSubmitted: dto.poSubmitted }
              : {}),
            ...(dto.notes !== undefined ? { notes: dto.notes.trim() } : {}),
            inputtedDailyCount: summary.inputtedDailyCount,
            totalMorning: summary.totalMorning,
            totalAfternoon: summary.totalAfternoon,
            totalEvening: summary.totalEvening,
            totalNormalHours: summary.totalNormalHours,
            totalOvertimeHours: summary.totalOvertimeHours,
            totalHours: summary.totalHours,
            billableNormalHours: summary.billableNormalHours,
            amountNormal: summary.amountNormal,
            amountOvertime: summary.amountOvertime,
            amountTotal: summary.amountTotal,
            equipmentRevenueAmount: summary.equipmentRevenueAmount,
            operatorRevenueAmount: summary.operatorRevenueAmount,
            ...(dto.lines
              ? {
                  lines: {
                    createMany: {
                      data: nextLinesData,
                    },
                  },
                }
              : {}),
          },
          include: TS_INCLUDE,
        });
      },
      { maxWait: 15000, timeout: 30000 },
    );

    return this.mapToDto(updated);
  }

  /**
   * Extends a DRAFT Timesheet's End Date (matching "Extend Date" in TS00008),
   * validating no overlap with other Timesheets on the same DO and appending new calendar rows.
   */
  async extendDate(
    id: string,
    dto: ExtendTimesheetDto,
    actor?: AuthenticatedUser,
  ): Promise<TimesheetHeaderDto> {
    const existing = await this.findActiveOrThrow(id);
    if (
      isUserOwnScoped(actor, 'timesheets') &&
      existing.salesOrder.salesPicId !== actor!.id
    ) {
      throw new ForbiddenException(
        'Akses ditolak: Anda tidak dapat memperpanjang Timesheet milik Sales PIC lain.',
      );
    }
    if (existing.status !== PrismaTsStatus.DRAFT) {
      throw new BadRequestException(
        'Hanya Timesheet berstatus DRAFT yang dapat diperpanjang tanggalnya.',
      );
    }

    const newEnd = new Date(`${dto.newEndDate.slice(0, 10)}T00:00:00.000Z`);
    if (newEnd <= existing.endDate) {
      throw new BadRequestException(
        `New End Date harus lebih besar dari End Date saat ini (${existing.endDate.toISOString().slice(0, 10)}).`,
      );
    }

    const nextDayAfterOldEnd = new Date(
      existing.endDate.getTime() + 24 * 60 * 60 * 1000,
    );
    await this.assertNoDateOverlap({
      excludeTsId: existing.id,
      deliveryOrderId: existing.deliveryOrderId,
      doNo: existing.deliveryOrder.doNo,
      startDate: existing.startDate,
      endDate: newEnd,
    });

    const addedDates = buildCalendarDates(
      nextDayAfterOldEnd.toISOString().slice(0, 10),
      newEnd.toISOString().slice(0, 10),
    );

    const rentalScheme = existing.salesOrder.rentalScheme as 'WET' | 'DRY';
    const rates: SplitHourlyRates = {
      equipmentRate: Number(existing.equipmentRate),
      equipmentOtRate: Number(existing.equipmentOtRate),
      operatorRate: Number(existing.operatorRate),
      operatorOtRate: Number(existing.operatorOtRate),
    };
    const minWorkingHours = Number(existing.minWorkingHours);

    const newLines = addedDates.map((d) => {
      const dow = d.getUTCDay();
      const isSunday = dow === 0;
      const shouldFill = Boolean(dto.autoFillWeekdays) && !isSunday;
      const morningHours = shouldFill ? Number(existing.workHoursMorning) : 0;
      const afternoonHours = shouldFill
        ? Number(existing.workHoursAfternoon)
        : 0;
      const eveningHours = shouldFill ? Number(existing.workHoursEvening) : 0;
      const overtimeHours = 0;

      const calc = calculateDailyTimesheetLine({
        isSunday,
        morningHours,
        afternoonHours,
        eveningHours,
        overtimeHours,
        minWorkingHours,
        rates,
        rentalScheme,
      });

      return {
        timesheetId: existing.id,
        workDate: d,
        dayName: DAY_NAMES[dow],
        isSunday,
        dailySlipRef: '',
        morningHours,
        afternoonHours,
        eveningHours,
        overtimeHours,
        ...calc,
      };
    });

    const combinedLines = [
      ...existing.lines.map((l) => ({
        morningHours: Number(l.morningHours),
        afternoonHours: Number(l.afternoonHours),
        eveningHours: Number(l.eveningHours),
        totalNormalHours: Number(l.totalNormalHours),
        totalOvertimeHours: Number(l.totalOvertimeHours),
        totalHours: Number(l.totalHours),
      })),
      ...newLines,
    ];

    const summary = calculateTimesheetSummary({
      lines: combinedLines,
      chargeRule: existing.chargeRule as ChargeRule,
      rateMultiplier: existing.rateMultiplier,
      rates,
      rentalScheme,
    });

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.opsTimesheetDailyLine.createMany({ data: newLines });
      return tx.opsTimesheetHeader.update({
        where: { id },
        data: {
          endDate: newEnd,
          inputtedDailyCount: summary.inputtedDailyCount,
          totalMorning: summary.totalMorning,
          totalAfternoon: summary.totalAfternoon,
          totalEvening: summary.totalEvening,
          totalNormalHours: summary.totalNormalHours,
          totalOvertimeHours: summary.totalOvertimeHours,
          totalHours: summary.totalHours,
          billableNormalHours: summary.billableNormalHours,
          amountNormal: summary.amountNormal,
          amountOvertime: summary.amountOvertime,
          amountTotal: summary.amountTotal,
          equipmentRevenueAmount: summary.equipmentRevenueAmount,
          operatorRevenueAmount: summary.operatorRevenueAmount,
        },
        include: TS_INCLUDE,
      });
    });

    return this.mapToDto(updated);
  }

  async submit(
    id: string,
    actor?: AuthenticatedUser,
  ): Promise<TimesheetHeaderDto> {
    const existing = await this.findActiveOrThrow(id);
    if (
      isUserOwnScoped(actor, 'timesheets') &&
      existing.salesOrder.salesPicId !== actor!.id
    ) {
      throw new ForbiddenException(
        'Akses ditolak: Anda tidak dapat mengajukan approval untuk Timesheet milik Sales PIC lain.',
      );
    }
    if (existing.status !== PrismaTsStatus.DRAFT) {
      throw new BadRequestException(
        'Hanya Timesheet DRAFT yang dapat di-submit untuk approval.',
      );
    }
    const updated = await this.prisma.opsTimesheetHeader.update({
      where: { id },
      data: { status: PrismaTsStatus.SUBMITTED },
      include: TS_INCLUDE,
    });
    return this.mapToDto(updated);
  }

  async approve(
    id: string,
    actorName?: string,
    bypassMatrixGuard = false,
  ): Promise<TimesheetHeaderDto> {
    if (!bypassMatrixGuard) {
      const cfg = await this.prisma.sysApprovalConfig.findUnique({
        where: { module: 'TIMESHEET' },
        select: { isActive: true, steps: { select: { id: true } } },
      });
      if (cfg?.isActive && cfg.steps.length > 0) {
        throw new BadRequestException(
          'Matrix Approval Timesheet aktif. Gunakan alur persetujuan berjenjang pada panel Approval Workflow.',
        );
      }
    }
    const existing = await this.findActiveOrThrow(id);
    if (existing.status !== PrismaTsStatus.SUBMITTED) {
      throw new BadRequestException(
        'Hanya Timesheet SUBMITTED yang dapat di-approve.',
      );
    }
    const updated = await this.prisma.opsTimesheetHeader.update({
      where: { id },
      data: {
        status: PrismaTsStatus.APPROVED,
        approvedBy: actorName || 'Operations Manager',
        approvedAt: new Date(),
      },
      include: TS_INCLUDE,
    });
    return this.mapToDto(updated);
  }

  async softDelete(
    id: string,
    actor?: AuthenticatedUser,
  ): Promise<{ id: string; tsNo: string; deletedAt: string }> {
    const existing = await this.findActiveOrThrow(id);
    if (
      isUserOwnScoped(actor, 'timesheets') &&
      existing.salesOrder.salesPicId !== actor!.id
    ) {
      throw new ForbiddenException(
        'Akses ditolak: Anda tidak dapat menghapus Timesheet milik Sales PIC lain.',
      );
    }
    if (existing.status !== PrismaTsStatus.DRAFT) {
      throw new BadRequestException(
        'Hanya Timesheet berstatus DRAFT yang dapat dihapus.',
      );
    }
    const now = new Date();
    await this.prisma.opsTimesheetHeader.update({
      where: { id },
      data: {
        deletedAt: now,
        tsNo: `${existing.tsNo}__DEL_${now.getTime().toString().slice(-5)}`,
      },
    });
    return {
      id: existing.id,
      tsNo: existing.tsNo,
      deletedAt: now.toISOString(),
    };
  }

  private async assertNoDateOverlap(params: {
    excludeTsId?: string;
    deliveryOrderId: string;
    doNo: string;
    startDate: Date;
    endDate: Date;
  }): Promise<void> {
    const conflict = await this.prisma.opsTimesheetHeader.findFirst({
      where: {
        deliveryOrderId: params.deliveryOrderId,
        deletedAt: null,
        ...(params.excludeTsId ? { id: { not: params.excludeTsId } } : {}),
        startDate: { lte: params.endDate },
        endDate: { gte: params.startDate },
      },
    });
    if (conflict) {
      throw new ConflictException(
        `Overlapping Timesheet: DO ${params.doNo} sudah memiliki Timesheet ${conflict.tsNo} untuk periode ${conflict.startDate.toISOString().slice(0, 10)} s.d ${conflict.endDate.toISOString().slice(0, 10)}. Tidak boleh ada tanggal yang ditagih ganda.`,
      );
    }
  }

  private async generateNextTsNumber(): Promise<string> {
    const count = await this.prisma.opsTimesheetHeader.count();
    let seq = count + 1;
    let candidate = `TS${String(seq).padStart(5, '0')}`;
    while (
      await this.prisma.opsTimesheetHeader.findUnique({
        where: { tsNo: candidate },
        select: { id: true },
      })
    ) {
      seq += 1;
      candidate = `TS${String(seq).padStart(5, '0')}`;
    }
    return candidate;
  }

  private async findActiveOrThrow(id: string): Promise<TimesheetWithRelations> {
    const record = await this.prisma.opsTimesheetHeader.findFirst({
      where: { id, deletedAt: null },
      include: TS_INCLUDE,
    });
    if (!record) {
      throw new NotFoundException(
        `Timesheet dengan ID "${id}" tidak ditemukan.`,
      );
    }
    return record;
  }

  private mapToDto(record: TimesheetWithRelations): TimesheetHeaderDto {
    return {
      id: record.id,
      tsNo: record.tsNo,
      deliveryOrderId: record.deliveryOrderId,
      deliveryOrderNo: record.deliveryOrder.doNo,
      salesOrderId: record.salesOrderId,
      salesOrderNo: record.salesOrder.soNo,
      customerName: record.salesOrder.customer.name,
      projectName: record.salesOrder.projectName,
      projectLocation:
        record.deliveryOrder.siteLocation || record.salesOrder.siteLocation,
      salesPicId: record.salesOrder.salesPicId ?? null,
      salesPicName: record.salesOrder.salesPic?.fullName ?? '',
      salesPicEmail: record.salesOrder.salesPic?.email ?? '',
      rentalScheme: record.salesOrder.rentalScheme as 'WET' | 'DRY',
      equipmentId: record.equipmentId,
      equipmentCode: record.equipment.code,
      equipmentModel: record.equipment.model,
      orderedEquipment: record.deliveryOrder.orderedEquipment,
      sequenceNo: record.sequenceNo,
      startDate: record.startDate.toISOString().slice(0, 10),
      endDate: record.endDate.toISOString().slice(0, 10),
      operatorName: record.operatorName,
      employeeTitle: record.employeeTitle,
      timesheetRef: record.timesheetRef,
      mobDemobChecked: record.mobDemobChecked,
      collectedDailyCount: record.collectedDailyCount,
      inputtedDailyCount: record.inputtedDailyCount,
      poSubmitted: record.poSubmitted,
      status: record.status as TimesheetStatus,
      chargeRule: record.chargeRule as ChargeRule,
      rateMultiplier: record.rateMultiplier,
      workHoursMorning: Number(record.workHoursMorning),
      workHoursAfternoon: Number(record.workHoursAfternoon),
      workHoursEvening: Number(record.workHoursEvening),
      minWorkingHours: Number(record.minWorkingHours),
      equipmentRate: Number(record.equipmentRate),
      equipmentOtRate: Number(record.equipmentOtRate),
      operatorRate: Number(record.operatorRate),
      operatorOtRate: Number(record.operatorOtRate),
      totalMorning: Number(record.totalMorning),
      totalAfternoon: Number(record.totalAfternoon),
      totalEvening: Number(record.totalEvening),
      totalNormalHours: Number(record.totalNormalHours),
      totalOvertimeHours: Number(record.totalOvertimeHours),
      totalHours: Number(record.totalHours),
      billableNormalHours: Number(record.billableNormalHours),
      amountNormal: Number(record.amountNormal),
      amountOvertime: Number(record.amountOvertime),
      amountTotal: Number(record.amountTotal),
      equipmentRevenueAmount: Number(record.equipmentRevenueAmount),
      operatorRevenueAmount: Number(record.operatorRevenueAmount),
      notes: record.notes,
      createdBy: record.createdBy,
      approvedBy: record.approvedBy,
      approvedAt: record.approvedAt ? record.approvedAt.toISOString() : null,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
      lines: record.lines.map((l) => ({
        id: l.id,
        workDate: l.workDate.toISOString().slice(0, 10),
        dayName: l.dayName,
        isSunday: l.isSunday,
        dailySlipRef: l.dailySlipRef,
        morningHours: Number(l.morningHours),
        afternoonHours: Number(l.afternoonHours),
        eveningHours: Number(l.eveningHours),
        overtimeHours: Number(l.overtimeHours),
        totalNormalHours: Number(l.totalNormalHours),
        totalOvertimeHours: Number(l.totalOvertimeHours),
        totalHours: Number(l.totalHours),
        amountNormal: Number(l.amountNormal),
        amountOvertime: Number(l.amountOvertime),
      })),
    };
  }
}

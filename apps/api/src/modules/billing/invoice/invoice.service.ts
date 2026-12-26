import {
  calculateDryRentalPeriodAmount,
  dateRangesOverlap,
  splitAmountByCalendarDays,
  type InvoiceDto,
  type InvoiceLineSource,
  type InvoiceStatus,
} from '@apexfleet/shared-types';
import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ApprovalService } from '../../approval/approval.service';
import type { AuthenticatedUser } from '../../auth/auth.decorators';
import {
  DeliveryOrderStatus as PrismaDoStatus,
  InvoiceLineSource as PrismaInvLineSource,
  InvoiceStatus as PrismaInvStatus,
  Prisma,
  ProductRole as PrismaProductRole,
  RevenueRecognitionStatus as PrismaRevStatus,
  TimesheetStatus as PrismaTsStatus,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  AccountingService,
  type PostJournalLineInput,
} from '../../accounting/accounting.service';
import type { GenerateInvoiceDto } from './dto/invoice.dto';

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const INVOICE_INCLUDE = {
  salesOrder: true,
  customer: true,
  lines: {
    include: { equipment: true },
    orderBy: { createdAt: 'asc' as const },
  },
  revenueSchedules: {
    orderBy: [
      { recognitionYear: 'asc' as const },
      { recognitionMonth: 'asc' as const },
      { incomeAccountCode: 'asc' as const },
    ],
  },
};

type InvoiceWithRelations = Prisma.BilInvoiceGetPayload<{
  include: typeof INVOICE_INCLUDE;
}>;

interface DraftScheduleEntry {
  equipmentId: string | null;
  recognitionYear: number;
  recognitionMonth: number;
  recognitionDate: Date;
  periodLabel: string;
  incomeAccountCode: string;
  basisMethod: string;
  daysInMonth: number;
  totalPeriodDays: number;
  amount: number;
  notes: string;
}

function formatDdMmmYyyy(iso: string): string {
  const clean = iso.slice(0, 10);
  const [y, m, d] = clean.split('-');
  const mIdx = Number(m) - 1;
  return `${d} ${MONTH_SHORT[mIdx] ?? m} ${y}`;
}

function endOfMonthDate(year: number, month: number): Date {
  return new Date(Date.UTC(year, month, 0));
}

@Injectable()
export class InvoiceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accountingService: AccountingService,
    @Optional()
    @Inject(forwardRef(() => ApprovalService))
    private readonly approvalService?: ApprovalService,
  ) {}

  async findAll(actor?: AuthenticatedUser): Promise<InvoiceDto[]> {
    const [records, resolveApproval] = await Promise.all([
      this.prisma.bilInvoice.findMany({
        where: { deletedAt: null },
        include: INVOICE_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
      this.approvalService
        ? this.approvalService.buildModuleApprovalStateResolver(
            'INVOICE',
            actor,
          )
        : Promise.resolve(null),
    ]);
    return records.map((r) => ({
      ...this.mapToDto(r),
      ...(resolveApproval ? { approvalState: resolveApproval(r.id) } : {}),
    }));
  }

  async findOne(id: string, actor?: AuthenticatedUser): Promise<InvoiceDto> {
    const [record, approvalState] = await Promise.all([
      this.findActiveOrThrow(id),
      this.approvalService
        ? this.approvalService.getDocumentApprovalStateSafe(
            'INVOICE',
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
   * Generates a DRAFT Sales Invoice from Approved Timesheets, DO Mob/Demob milestones, and/or Additional Charges.
   * Simultaneously builds the Hybrid PSAK 72 Cross-Period Revenue Recognition Schedule:
   * - WET ACTUAL_HOURS: exact daily hours per month from ops_timesheet_daily_line
   * - MIN_CHARGE top-up & DRY Fixed: calendar-day prorata split across months
   * - DO Mob/Demob: recognized on Delivery Date (50%) & Return Date (50%)
   */
  async generate(
    dto: GenerateInvoiceDto,
    actorName?: string,
  ): Promise<InvoiceDto> {
    const so = await this.prisma.comSalesOrder.findFirst({
      where: { id: dto.salesOrderId, deletedAt: null },
      include: {
        customer: true,
        charges: true,
        items: {
          include: { product: true },
          orderBy: { sequenceNo: 'asc' },
        },
      },
    });
    if (!so) {
      throw new NotFoundException('Sales Order tidak ditemukan.');
    }

    const tsIds = dto.timesheetIds ?? [];
    const doIds = dto.deliveryOrderIds ?? [];
    const dryRentalItems = dto.dryRentalItems ?? [];

    const timesheets =
      tsIds.length > 0
        ? await this.prisma.opsTimesheetHeader.findMany({
            where: {
              id: { in: tsIds },
              salesOrderId: so.id,
              deletedAt: null,
            },
            include: {
              equipment: true,
              lines: { orderBy: { workDate: 'asc' } },
            },
          })
        : [];

    for (const ts of timesheets) {
      if (ts.status !== PrismaTsStatus.APPROVED) {
        throw new BadRequestException(
          `Timesheet ${ts.tsNo} berstatus ${ts.status}. Hanya Timesheet APPROVED yang dapat ditagihkan.`,
        );
      }
    }

    const deliveryOrders =
      doIds.length > 0
        ? await this.prisma.opsDeliveryOrder.findMany({
            where: {
              id: { in: doIds },
              salesOrderId: so.id,
              deletedAt: null,
            },
            include: { equipment: true },
          })
        : [];

    const invoiceLines: Array<{
      sourceType: PrismaInvLineSource;
      sourceId: string | null;
      equipmentId: string | null;
      description: string;
      periodStart: Date | null;
      periodEnd: Date | null;
      incomeAccountCode: string;
      isPph23Object: boolean;
      quantity: number;
      unitLabel: string;
      unitRate: number;
      lineSubtotal: number;
    }> = [];

    const schedules: DraftScheduleEntry[] = [];

    // 1. Pull Approved Timesheets -> Equipment (4101) & Operator (4104) + Hybrid Cross-Period Split
    for (const ts of timesheets) {
      const startIso = ts.startDate.toISOString().slice(0, 10);
      const endIso = ts.endDate.toISOString().slice(0, 10);
      const eqRev = Number(ts.equipmentRevenueAmount);
      const opRev = Number(ts.operatorRevenueAmount);
      const eqRate = Number(ts.equipmentRate);
      const eqOtRate = Number(ts.equipmentOtRate);
      const opRate = Number(ts.operatorRate);
      const opOtRate = Number(ts.operatorOtRate);

      if (eqRev > 0) {
        invoiceLines.push({
          sourceType: PrismaInvLineSource.TIMESHEET,
          sourceId: ts.id,
          equipmentId: ts.equipmentId,
          description: `Equipment Rental — ${ts.equipment.code} (${ts.tsNo}: ${startIso} s.d ${endIso})`,
          periodStart: ts.startDate,
          periodEnd: ts.endDate,
          incomeAccountCode: '4101',
          isPph23Object: true,
          quantity: Number(ts.billableNormalHours) + Number(ts.totalOvertimeHours),
          unitLabel: 'Hours',
          unitRate: eqRate,
          lineSubtotal: eqRev,
        });
      }

      if (opRev > 0) {
        invoiceLines.push({
          sourceType: PrismaInvLineSource.TIMESHEET,
          sourceId: ts.id,
          equipmentId: ts.equipmentId,
          description: `Operator Service — ${ts.equipment.code} (${ts.tsNo}: ${startIso} s.d ${endIso})`,
          periodStart: ts.startDate,
          periodEnd: ts.endDate,
          incomeAccountCode: '4104',
          isPph23Object: true,
          quantity: Number(ts.billableNormalHours) + Number(ts.totalOvertimeHours),
          unitLabel: 'Hours',
          unitRate: opRate,
          lineSubtotal: opRev,
        });
      }

      // Build Hybrid Revenue Schedule per month for this Timesheet:
      // Part A: Actual daily hours worked in each calendar month (from ops_timesheet_daily_line)
      const actualEqByMonth = new Map<string, { year: number; month: number; days: number; amount: number }>();
      const actualOpByMonth = new Map<string, { year: number; month: number; days: number; amount: number }>();

      let actualEqTotal = 0;
      let actualOpTotal = 0;

      for (const line of ts.lines) {
        const y = line.workDate.getUTCFullYear();
        const m = line.workDate.getUTCMonth() + 1;
        const key = `${y}-${String(m).padStart(2, '0')}`;
        const normH = Number(line.totalNormalHours);
        const otH = Number(line.totalOvertimeHours);
        const dayEq = Math.round(normH * eqRate + otH * eqOtRate);
        const dayOp = Math.round(normH * opRate + otH * opOtRate);
        actualEqTotal += dayEq;
        actualOpTotal += dayOp;

        const curEq = actualEqByMonth.get(key) ?? { year: y, month: m, days: 0, amount: 0 };
        curEq.days += 1;
        curEq.amount += dayEq;
        actualEqByMonth.set(key, curEq);

        const curOp = actualOpByMonth.get(key) ?? { year: y, month: m, days: 0, amount: 0 };
        curOp.days += 1;
        curOp.amount += dayOp;
        actualOpByMonth.set(key, curOp);
      }

      const totalDaysInTs = ts.lines.length || 1;
      const pushMergedSchedules = (
        coaCode: string,
        totalRev: number,
        actualTotal: number,
        actualMap: Map<string, { year: number; month: number; days: number; amount: number }>,
      ) => {
        if (totalRev <= 0) return;
        const topUp = Math.max(0, totalRev - actualTotal);
        const topUpBuckets =
          topUp > 0 ? splitAmountByCalendarDays(topUp, startIso, endIso) : [];
        const topUpMap = new Map(
          topUpBuckets.map((b) => [`${b.year}-${String(b.month).padStart(2, '0')}`, b]),
        );

        const allKeys = Array.from(
          new Set([...actualMap.keys(), ...topUpMap.keys()]),
        ).sort();

        let allocated = 0;
        allKeys.forEach((key, idx) => {
          const act = actualMap.get(key);
          const top = topUpMap.get(key);
          const year = act?.year ?? top!.year;
          const month = act?.month ?? top!.month;
          const days = act?.days ?? top?.daysInMonth ?? 0;
          const rawAmt = (act?.amount ?? 0) + (top?.amount ?? 0);
          const amount =
            idx === allKeys.length - 1 ? totalRev - allocated : rawAmt;
          allocated += amount;

          if (amount > 0) {
            schedules.push({
              equipmentId: ts.equipmentId,
              recognitionYear: year,
              recognitionMonth: month,
              recognitionDate: endOfMonthDate(year, month),
              periodLabel: `${MONTH_SHORT[month - 1]} ${year}`,
              incomeAccountCode: coaCode,
              basisMethod:
                topUp > 0 ? 'HYBRID_ACTUAL_PLUS_PRORATA' : 'ACTUAL_DAILY_HOURS',
              daysInMonth: days,
              totalPeriodDays: totalDaysInTs,
              amount,
              notes: `${ts.tsNo} (${ts.equipment.code})`,
            });
          }
        });
      };

      pushMergedSchedules('4101', eqRev, actualEqTotal, actualEqByMonth);
      pushMergedSchedules('4104', opRev, actualOpTotal, actualOpByMonth);
    }

    // 1B. Pull DRY Fixed Rental Items per Delivery Order -> CoA 4101 + Calendar-Day Prorata Schedule
    if (dryRentalItems.length > 0) {
      if (so.rentalScheme !== 'DRY') {
        throw new BadRequestException(
          `Sales Order ${so.soNo} ber-skema ${so.rentalScheme}. Penagihan DRY Fixed Rental hanya berlaku untuk kontrak DRY Rental.`,
        );
      }

      const dryDoIds = Array.from(
        new Set(dryRentalItems.map((i) => i.deliveryOrderId)),
      );

      const [dryDeliveryOrders, existingFixedLines] = await Promise.all([
        this.prisma.opsDeliveryOrder.findMany({
          where: {
            id: { in: dryDoIds },
            salesOrderId: so.id,
            deletedAt: null,
          },
          include: { equipment: true },
        }),
        this.prisma.bilInvoiceLine.findMany({
          where: {
            sourceType: PrismaInvLineSource.FIXED_CONTRACT,
            sourceId: { in: dryDoIds },
            invoice: {
              deletedAt: null,
              status: {
                in: [
                  PrismaInvStatus.DRAFT,
                  PrismaInvStatus.APPROVED,
                  PrismaInvStatus.PARTIALLY_PAID,
                  PrismaInvStatus.PAID,
                ],
              },
            },
          },
          include: {
            invoice: { select: { invoiceNo: true, status: true } },
          },
        }),
      ]);

      const dryDoMap = new Map(dryDeliveryOrders.map((d) => [d.id, d]));
      const billedByDo = new Map<
        string,
        Array<{ invoiceNo: string; periodStart: string; periodEnd: string }>
      >();

      for (const ex of existingFixedLines) {
        if (!ex.sourceId || !ex.periodStart || !ex.periodEnd) continue;
        const list = billedByDo.get(ex.sourceId) ?? [];
        list.push({
          invoiceNo: ex.invoice.invoiceNo,
          periodStart: ex.periodStart.toISOString().slice(0, 10),
          periodEnd: ex.periodEnd.toISOString().slice(0, 10),
        });
        billedByDo.set(ex.sourceId, list);
      }

      for (const item of dryRentalItems) {
        const doItem = dryDoMap.get(item.deliveryOrderId);
        if (!doItem) {
          throw new NotFoundException(
            'Delivery Order DRY yang dipilih tidak ditemukan pada Sales Order ini.',
          );
        }
        if (
          doItem.status !== PrismaDoStatus.DELIVERED &&
          doItem.status !== PrismaDoStatus.RETURNED
        ) {
          throw new BadRequestException(
            `DO ${doItem.doNo} masih berstatus ${doItem.status}. Penagihan DRY Rental wajib memiliki DO berstatus DELIVERED atau RETURNED sebagai Proof of Delivery (PSAK 72).`,
          );
        }

        const pStartIso = item.periodStart.slice(0, 10);
        const pEndIso = item.periodEnd.slice(0, 10);
        if (pEndIso < pStartIso) {
          throw new BadRequestException(
            `End Date (${pEndIso}) tidak boleh lebih awal dari Start Date (${pStartIso}) pada ${doItem.doNo}.`,
          );
        }

        const existingForDo = billedByDo.get(doItem.id) ?? [];
        const conflict = existingForDo.find((r) =>
          dateRangesOverlap(pStartIso, pEndIso, r.periodStart, r.periodEnd),
        );
        if (conflict) {
          throw new BadRequestException(
            `Periode ${pStartIso} s.d ${pEndIso} untuk ${doItem.doNo} bentrok dengan ${conflict.invoiceNo} (${conflict.periodStart} s.d ${conflict.periodEnd}). Anti-Double-Billing aktif.`,
          );
        }

        // Prevent duplicate/overlapping periods for the same DO within one invoice submission
        existingForDo.push({
          invoiceNo: 'Draft ini',
          periodStart: pStartIso,
          periodEnd: pEndIso,
        });
        billedByDo.set(doItem.id, existingForDo);

        // Resolve matching SO Order Line by sequenceNo (Equipment Rental line)
        const seqItems = so.items.filter(
          (l) => l.sequenceNo === doItem.sequenceNo,
        );
        const matchedSoLine =
          seqItems.find(
            (l) => l.product?.productRole === PrismaProductRole.EQUIPMENT_RENTAL,
          ) ??
          seqItems.find(
            (l) => !l.requiresTimesheet && !/mob|demob/i.test(l.productLabel),
          ) ??
          so.items.find(
            (l) => l.product?.productRole === PrismaProductRole.EQUIPMENT_RENTAL,
          ) ??
          so.items[0];

        const baseRate = Number(matchedSoLine?.unitRate ?? 0);
        const uom = matchedSoLine?.uom ?? 'MONTHLY';
        const calc = calculateDryRentalPeriodAmount(
          baseRate,
          uom,
          pStartIso,
          pEndIso,
        );

        const finalAmount =
          item.amountOverride !== undefined && item.amountOverride !== null
            ? Math.round(Number(item.amountOverride))
            : calc.amount;

        if (finalAmount <= 0) {
          throw new BadRequestException(
            `Nominal sewa DRY untuk ${doItem.doNo} harus lebih besar dari Rp 0.`,
          );
        }

        const noteSuffix = item.notes?.trim() ? ` · ${item.notes.trim()}` : '';
        invoiceLines.push({
          sourceType: PrismaInvLineSource.FIXED_CONTRACT,
          sourceId: doItem.id,
          equipmentId: doItem.equipmentId,
          description: `DRY Equipment Rental — ${doItem.equipment.code} (${doItem.doNo}: ${formatDdMmmYyyy(pStartIso)} s.d ${formatDdMmmYyyy(pEndIso)})${noteSuffix}`,
          periodStart: new Date(`${pStartIso}T00:00:00.000Z`),
          periodEnd: new Date(`${pEndIso}T00:00:00.000Z`),
          incomeAccountCode: '4101',
          isPph23Object: true,
          quantity: calc.quantity > 0 ? calc.quantity : 1,
          unitLabel: calc.unitLabel,
          unitRate: baseRate > 0 ? baseRate : finalAmount,
          lineSubtotal: finalAmount,
        });

        const dryBuckets = splitAmountByCalendarDays(
          finalAmount,
          pStartIso,
          pEndIso,
        );
        for (const b of dryBuckets) {
          schedules.push({
            equipmentId: doItem.equipmentId,
            recognitionYear: b.year,
            recognitionMonth: b.month,
            recognitionDate: endOfMonthDate(b.year, b.month),
            periodLabel: b.periodLabel,
            incomeAccountCode: '4101',
            basisMethod: 'CALENDAR_DAY_PRORATA',
            daysInMonth: b.daysInMonth,
            totalPeriodDays: b.totalPeriodDays,
            amount: b.amount,
            notes: `DRY Rental ${doItem.doNo} (${doItem.equipment.code})`,
          });
        }
      }
    }

    // 2. Pull Delivery Order Mob/Demob Milestones (50% Delivered / 50% Returned -> CoA 4102)
    for (const doItem of deliveryOrders) {
      const recMob = Number(doItem.recognizedMobAmount);
      const recDemob = Number(doItem.recognizedDemobAmount);
      const coaCode = doItem.incomeAccountCode || '4102';

      if (recMob > 0) {
        const evDate = doItem.deliveryDate ?? new Date(dto.issueDate);
        invoiceLines.push({
          sourceType: PrismaInvLineSource.MOB_DEMOB_DO,
          sourceId: doItem.id,
          equipmentId: doItem.equipmentId,
          description: `Mobilization (${Number(doItem.mobSplitPct)}%) — ${doItem.equipment.code} (${doItem.doNo})`,
          periodStart: evDate,
          periodEnd: evDate,
          incomeAccountCode: coaCode,
          isPph23Object: true,
          quantity: 1,
          unitLabel: 'Milestone',
          unitRate: recMob,
          lineSubtotal: recMob,
        });
        schedules.push({
          equipmentId: doItem.equipmentId,
          recognitionYear: evDate.getUTCFullYear(),
          recognitionMonth: evDate.getUTCMonth() + 1,
          recognitionDate: evDate,
          periodLabel: `${MONTH_SHORT[evDate.getUTCMonth()]} ${evDate.getUTCFullYear()}`,
          incomeAccountCode: coaCode,
          basisMethod: 'EVENT_DATE',
          daysInMonth: 1,
          totalPeriodDays: 1,
          amount: recMob,
          notes: `Mobilization ${doItem.doNo}`,
        });
      }

      if (recDemob > 0) {
        const evDate = doItem.returnDate ?? new Date(dto.issueDate);
        invoiceLines.push({
          sourceType: PrismaInvLineSource.MOB_DEMOB_DO,
          sourceId: doItem.id,
          equipmentId: doItem.equipmentId,
          description: `Demobilization (${Number(doItem.demobSplitPct)}%) — ${doItem.equipment.code} (${doItem.doNo})`,
          periodStart: evDate,
          periodEnd: evDate,
          incomeAccountCode: coaCode,
          isPph23Object: true,
          quantity: 1,
          unitLabel: 'Milestone',
          unitRate: recDemob,
          lineSubtotal: recDemob,
        });
        schedules.push({
          equipmentId: doItem.equipmentId,
          recognitionYear: evDate.getUTCFullYear(),
          recognitionMonth: evDate.getUTCMonth() + 1,
          recognitionDate: evDate,
          periodLabel: `${MONTH_SHORT[evDate.getUTCMonth()]} ${evDate.getUTCFullYear()}`,
          incomeAccountCode: coaCode,
          basisMethod: 'EVENT_DATE',
          daysInMonth: 1,
          totalPeriodDays: 1,
          amount: recDemob,
          notes: `Demobilization ${doItem.doNo}`,
        });
      }
    }

    // 3. Optional Additional Charges from SO
    if (dto.includeAdditionalCharges && so.charges.length > 0) {
      const issueD = new Date(`${dto.issueDate.slice(0, 10)}T00:00:00.000Z`);
      for (const chg of so.charges) {
        const amt = Number(chg.lineSubtotal);
        if (amt <= 0) continue;
        const coaCode = chg.chargeType === 'MANPOWER' ? '4104' : '4105';
        invoiceLines.push({
          sourceType: PrismaInvLineSource.ADDITIONAL_CHARGE,
          sourceId: chg.id,
          equipmentId: null,
          description: `${chg.chargeType.replace(/_/g, ' ')} — ${chg.description}`,
          periodStart: issueD,
          periodEnd: issueD,
          incomeAccountCode: coaCode,
          isPph23Object: chg.chargeType !== 'MESS_OPERATOR',
          quantity: chg.quantity,
          unitLabel: chg.unitLabel,
          unitRate: Number(chg.unitRate),
          lineSubtotal: amt,
        });
        schedules.push({
          equipmentId: null,
          recognitionYear: issueD.getUTCFullYear(),
          recognitionMonth: issueD.getUTCMonth() + 1,
          recognitionDate: issueD,
          periodLabel: `${MONTH_SHORT[issueD.getUTCMonth()]} ${issueD.getUTCFullYear()}`,
          incomeAccountCode: coaCode,
          basisMethod: 'EVENT_DATE',
          daysInMonth: 1,
          totalPeriodDays: 1,
          amount: amt,
          notes: chg.description,
        });
      }
    }

    if (invoiceLines.length === 0) {
      throw new BadRequestException(
        'Pilih minimal 1 Approved Timesheet, DRY Fixed Rental (DO), DO Mob/Demob Milestone, atau Additional Charge untuk membuat Invoice.',
      );
    }

    const dppAmount = invoiceLines.reduce((sum, l) => sum + l.lineSubtotal, 0);
    const ppnRate = Number(so.ppnRate) || 11;
    const ppnAmount = Math.round((dppAmount * ppnRate) / 100);
    const grandTotal = dppAmount + ppnAmount;
    const pph23Base = invoiceLines
      .filter((l) => l.isPph23Object)
      .reduce((sum, l) => sum + l.lineSubtotal, 0);
    const pph23Estimated = Math.round((pph23Base * 2) / 100);

    const invoiceNo = await this.generateNextInvoiceNo(dto.issueDate);

    const created = await this.prisma.bilInvoice.create({
      data: {
        invoiceNo,
        salesOrderId: so.id,
        customerId: so.customerId,
        issueDate: new Date(`${dto.issueDate.slice(0, 10)}T00:00:00.000Z`),
        dueDate: new Date(`${dto.dueDate.slice(0, 10)}T00:00:00.000Z`),
        status: PrismaInvStatus.DRAFT,
        dppAmount,
        ppnRate,
        ppnAmount,
        grandTotal,
        pph23Estimated,
        notes: dto.notes?.trim() ?? '',
        createdBy: actorName || 'Finance Billing',
        lines: {
          create: invoiceLines,
        },
        revenueSchedules: {
          create: schedules,
        },
      },
      include: INVOICE_INCLUDE,
    });

    return this.mapToDto(created);
  }

  /**
   * Approves a DRAFT Invoice atomically:
   * 1. Locks Invoice as APPROVED (immutable) & marks linked Timesheets as BILLED.
   * 2. Posts PSAK 72 Double-Entry Journals:
   *    - For prior-month revenue schedules (recognitionYear/Month < issueYear/Month):
   *      Posts Cut-Off Accrual Journal on recognitionDate (or shifts to nearest OPEN period if CLOSED!):
   *      Dr. 1106 Unbilled Revenue / Cr. 410x Revenue
   *    - For Invoice Issue Journal on issueDate:
   *      Dr. 1102 Accounts Receivable (Grand Total)
   *      Cr. 1106 Unbilled Revenue (clearing prior-month accrued portion)
   *      Cr. 410x Revenue (current-month portion)
   *      Cr. 2103 Unearned Revenue (future-month deferred portion, if any)
   *      Cr. 2102 Hutang PPN Keluaran (PPN 11%)
   */
  async approve(
    id: string,
    actorName?: string,
    bypassMatrixGuard = false,
  ): Promise<InvoiceDto> {
    if (!bypassMatrixGuard) {
      const cfg = await this.prisma.sysApprovalConfig.findUnique({
        where: { module: 'INVOICE' },
        select: { isActive: true, steps: { select: { id: true } } },
      });
      if (cfg?.isActive && cfg.steps.length > 0) {
        throw new BadRequestException(
          'Matrix Approval Sales Invoice aktif. Ajukan & selesaikan seluruh step persetujuan pada panel Approval Workflow.',
        );
      }
    }
    const existing = await this.findActiveOrThrow(id);
    if (existing.status !== PrismaInvStatus.DRAFT) {
      throw new BadRequestException(
        'Hanya Invoice berstatus DRAFT yang dapat di-approve.',
      );
    }

    const issueYear = existing.issueDate.getUTCFullYear();
    const issueMonth = existing.issueDate.getUTCMonth() + 1;
    const issueYmKey = issueYear * 100 + issueMonth;

    const approved = await this.prisma.$transaction(async (tx) => {
      // Group schedules into prior months (< issueYm), current month (=== issueYm), future months (> issueYm)
      const priorByMonth = new Map<string, typeof existing.revenueSchedules>();
      const currentMonthSchedules: typeof existing.revenueSchedules = [];
      const futureMonthSchedules: typeof existing.revenueSchedules = [];

      for (const sched of existing.revenueSchedules) {
        const schedYm = sched.recognitionYear * 100 + sched.recognitionMonth;
        if (schedYm < issueYmKey) {
          const key = `${sched.recognitionYear}-${String(sched.recognitionMonth).padStart(2, '0')}`;
          const list = priorByMonth.get(key) ?? [];
          list.push(sched);
          priorByMonth.set(key, list);
        } else if (schedYm === issueYmKey) {
          currentMonthSchedules.push(sched);
        } else {
          futureMonthSchedules.push(sched);
        }
      }

      let totalUnbilledCleared = 0;

      // 1. Post Prior-Month Cut-Off Accrual Journals (Dr. 1106 Unbilled Revenue / Cr. 410x Revenue)
      for (const [, monthSchedules] of priorByMonth.entries()) {
        const monthTotal = monthSchedules.reduce(
          (sum, s) => sum + Number(s.amount),
          0,
        );
        if (monthTotal <= 0) continue;
        totalUnbilledCleared += monthTotal;

        const first = monthSchedules[0];
        const jLines: PostJournalLineInput[] = [
          {
            coaCode: '1106',
            equipmentId: null,
            description: `Unbilled Revenue Cut-Off ${first.periodLabel} — ${existing.invoiceNo}`,
            debit: monthTotal,
            credit: 0,
          },
          ...monthSchedules.map((s) => ({
            coaCode: s.incomeAccountCode,
            equipmentId: s.equipmentId,
            description: `Pendapatan ${s.periodLabel} (${s.basisMethod}) — ${s.notes}`,
            debit: 0,
            credit: Number(s.amount),
          })),
        ];

        const posted = await this.accountingService.postJournalTx(tx, {
          entryDate: first.recognitionDate,
          sourceModule: 'BILLING_CUTOFF',
          sourceId: existing.id,
          referenceNo: existing.invoiceNo,
          description: `Pengakuan Pendapatan Cut-Off ${first.periodLabel} untuk ${existing.invoiceNo} (${existing.customer.name})`,
          createdBy: actorName || 'Auto-Billing Engine',
          lines: jLines,
        });

        await tx.bilInvoiceRevenueSchedule.updateMany({
          where: { id: { in: monthSchedules.map((s) => s.id) } },
          data: { status: PrismaRevStatus.RECOGNIZED, journalId: posted.id },
        });
      }

      // 2. Post Main Sales Invoice Journal on issueDate
      const mainLines: PostJournalLineInput[] = [
        {
          coaCode: '1102',
          equipmentId: null,
          description: `Piutang Usaha — ${existing.customer.name} (${existing.invoiceNo})`,
          debit: Number(existing.grandTotal),
          credit: 0,
        },
      ];

      if (totalUnbilledCleared > 0) {
        mainLines.push({
          coaCode: '1106',
          equipmentId: null,
          description: `Penyelesaian Unbilled Revenue Cut-Off — ${existing.invoiceNo}`,
          debit: 0,
          credit: totalUnbilledCleared,
        });
      }

      for (const s of currentMonthSchedules) {
        mainLines.push({
          coaCode: s.incomeAccountCode,
          equipmentId: s.equipmentId,
          description: `Pendapatan ${s.periodLabel} (${s.basisMethod}) — ${s.notes}`,
          debit: 0,
          credit: Number(s.amount),
        });
      }

      const futureTotal = futureMonthSchedules.reduce(
        (sum, s) => sum + Number(s.amount),
        0,
      );
      if (futureTotal > 0) {
        mainLines.push({
          coaCode: '2103',
          equipmentId: null,
          description: `Pendapatan Diterima Dimuka (Deferred Future Months) — ${existing.invoiceNo}`,
          debit: 0,
          credit: futureTotal,
        });
      }

      if (Number(existing.ppnAmount) > 0) {
        mainLines.push({
          coaCode: '2102',
          equipmentId: null,
          description: `Hutang PPN Keluaran (${Number(existing.ppnRate)}%) — ${existing.invoiceNo}`,
          debit: 0,
          credit: Number(existing.ppnAmount),
        });
      }

      const mainJournal = await this.accountingService.postJournalTx(tx, {
        entryDate: existing.issueDate,
        sourceModule: 'BILLING_INVOICE',
        sourceId: existing.id,
        referenceNo: existing.invoiceNo,
        description: `Sales Invoice ${existing.invoiceNo} — ${existing.customer.name} (SO ${existing.salesOrder.soNo})`,
        createdBy: actorName || 'Auto-Billing Engine',
        lines: mainLines,
      });

      if (currentMonthSchedules.length > 0) {
        await tx.bilInvoiceRevenueSchedule.updateMany({
          where: { id: { in: currentMonthSchedules.map((s) => s.id) } },
          data: {
            status: PrismaRevStatus.RECOGNIZED,
            journalId: mainJournal.id,
          },
        });
      }

      // 3. Mark linked Timesheets as BILLED
      const linkedTsIds = Array.from(
        new Set(
          existing.lines
            .filter(
              (l) =>
                l.sourceType === PrismaInvLineSource.TIMESHEET && l.sourceId,
            )
            .map((l) => l.sourceId!),
        ),
      );
      if (linkedTsIds.length > 0) {
        await tx.opsTimesheetHeader.updateMany({
          where: { id: { in: linkedTsIds } },
          data: { status: PrismaTsStatus.BILLED },
        });
      }

      return tx.bilInvoice.update({
        where: { id: existing.id },
        data: {
          status: PrismaInvStatus.APPROVED,
          approvedBy: actorName || 'Finance Controller',
          approvedAt: new Date(),
        },
        include: INVOICE_INCLUDE,
      });
    });

    return this.mapToDto(approved);
  }

  async softDelete(
    id: string,
  ): Promise<{ id: string; invoiceNo: string; deletedAt: string }> {
    const existing = await this.findActiveOrThrow(id);
    if (existing.status !== PrismaInvStatus.DRAFT) {
      throw new BadRequestException(
        'Invoice yang sudah APPROVED bersifat immutable dan tidak dapat dihapus. Gunakan Credit Note untuk koreksi.',
      );
    }
    const now = new Date();
    await this.prisma.bilInvoice.update({
      where: { id },
      data: {
        deletedAt: now,
        invoiceNo: `${existing.invoiceNo}__DEL_${now.getTime().toString().slice(-5)}`,
      },
    });
    return {
      id: existing.id,
      invoiceNo: existing.invoiceNo,
      deletedAt: now.toISOString(),
    };
  }

  private async generateNextInvoiceNo(issueDateIso: string): Promise<string> {
    const d = new Date(`${issueDateIso.slice(0, 10)}T00:00:00.000Z`);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const prefix = `INV/${yyyy}/${mm}/`;
    const count = await this.prisma.bilInvoice.count({
      where: { invoiceNo: { startsWith: prefix } },
    });
    let seq = count + 1;
    let candidate = `${prefix}${String(seq).padStart(4, '0')}`;
    while (
      await this.prisma.bilInvoice.findUnique({
        where: { invoiceNo: candidate },
        select: { id: true },
      })
    ) {
      seq += 1;
      candidate = `${prefix}${String(seq).padStart(4, '0')}`;
    }
    return candidate;
  }

  private async findActiveOrThrow(id: string): Promise<InvoiceWithRelations> {
    const record = await this.prisma.bilInvoice.findFirst({
      where: { id, deletedAt: null },
      include: INVOICE_INCLUDE,
    });
    if (!record) {
      throw new NotFoundException(`Invoice dengan ID "${id}" tidak ditemukan.`);
    }
    return record;
  }

  private mapToDto(record: InvoiceWithRelations): InvoiceDto {
    return {
      id: record.id,
      invoiceNo: record.invoiceNo,
      salesOrderId: record.salesOrderId,
      salesOrderNo: record.salesOrder.soNo,
      customerPoNo: record.salesOrder.customerPoNo || '',
      paymentTerm: record.salesOrder.paymentTerm || 'NET 30',
      rentalScheme: (record.salesOrder.rentalScheme as 'WET' | 'DRY') || 'WET',
      customerId: record.customerId,
      customerName: record.customer.name,
      customerNpwp: record.customer.npwp,
      customerAddress: record.customer.address,
      projectName: record.salesOrder.projectName,
      issueDate: record.issueDate.toISOString().slice(0, 10),
      dueDate: record.dueDate.toISOString().slice(0, 10),
      status: record.status as InvoiceStatus,
      dppAmount: Number(record.dppAmount),
      ppnRate: Number(record.ppnRate),
      ppnAmount: Number(record.ppnAmount),
      grandTotal: Number(record.grandTotal),
      pph23Estimated: Number(record.pph23Estimated),
      paidAmount: Number(record.paidAmount),
      notes: record.notes,
      createdBy: record.createdBy,
      approvedBy: record.approvedBy,
      approvedAt: record.approvedAt ? record.approvedAt.toISOString() : null,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
      lines: record.lines.map((l) => ({
        id: l.id,
        sourceType: l.sourceType as InvoiceLineSource,
        sourceId: l.sourceId,
        equipmentId: l.equipmentId,
        equipmentCode: l.equipment?.code ?? null,
        description: l.description,
        periodStart: l.periodStart
          ? l.periodStart.toISOString().slice(0, 10)
          : null,
        periodEnd: l.periodEnd ? l.periodEnd.toISOString().slice(0, 10) : null,
        incomeAccountCode: l.incomeAccountCode,
        isPph23Object: l.isPph23Object,
        quantity: Number(l.quantity),
        unitLabel: l.unitLabel,
        unitRate: Number(l.unitRate),
        lineSubtotal: Number(l.lineSubtotal),
      })),
      revenueSchedules: record.revenueSchedules.map((s) => ({
        id: s.id,
        equipmentId: s.equipmentId,
        recognitionYear: s.recognitionYear,
        recognitionMonth: s.recognitionMonth,
        recognitionDate: s.recognitionDate.toISOString().slice(0, 10),
        periodLabel: s.periodLabel,
        incomeAccountCode: s.incomeAccountCode,
        basisMethod: s.basisMethod,
        daysInMonth: s.daysInMonth,
        totalPeriodDays: s.totalPeriodDays,
        amount: Number(s.amount),
        status: s.status as 'SCHEDULED' | 'RECOGNIZED',
        journalId: s.journalId,
        notes: s.notes,
      })),
    };
  }
}

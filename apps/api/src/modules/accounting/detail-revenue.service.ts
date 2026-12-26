import {
  buildMonthColumnsForRange,
  calculateDryRentalPeriodAmount,
  DETAIL_REVENUE_BILLING_FILTERS,
  type DetailRevenueBillingStatusFilter,
  type DetailRevenueDueStatus,
  type DetailRevenueQueryParams,
  type DetailRevenueReportDto,
  type DetailRevenueRowDto,
  type DetailRevenueRowType,
  type DetailRevenueSummaryDto,
  splitAmountByCalendarDays,
  subtractDateRanges,
} from '@apexfleet/shared-types';
import { BadRequestException, Injectable } from '@nestjs/common';
import {
  ChargeType,
  DeliveryOrderStatus,
  InvoiceLineSource,
  InvoiceStatus,
  ProductRole,
  SalesOrderStatus,
  TimesheetStatus,
} from '@prisma/client';
import * as ExcelJS from 'exceljs';
import { PrismaService } from '../../prisma/prisma.service';

interface ApprovedInvoiceAgg {
  invoiceNos: Set<string>;
  invoiceDates: Set<string>;
  latestIssueDate: string;
  totalDpp: number;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const TRAN_TYPE_SORT_ORDER: Record<DetailRevenueRowType, number> = {
  DO: 1,
  CHARGE: 2,
  TS: 3,
  DRY: 4,
};

function toIsoDate(d: Date | null | undefined, fallback: string): string {
  if (!d) return fallback;
  return d.toISOString().slice(0, 10);
}

function monthKeyFromIso(isoDate: string): string {
  return isoDate.slice(0, 7);
}

function diffCalendarDays(fromIso: string, toIso: string): number {
  const from = new Date(`${fromIso.slice(0, 10)}T00:00:00.000Z`).getTime();
  const to = new Date(`${toIso.slice(0, 10)}T00:00:00.000Z`).getTime();
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.floor((to - from) / (24 * 60 * 60 * 1000));
}

function formatExcelDateDisplay(isoDate: string): string {
  if (!isoDate || !ISO_DATE_RE.test(isoDate)) return '';
  const months = [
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
  const [y, m, d] = isoDate.split('-');
  const mIdx = Number(m) - 1;
  return `${d} ${months[mIdx] ?? m} ${y}`;
}

function columnIndexToLetter(colIndex: number): string {
  let n = colIndex;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

@Injectable()
export class DetailRevenueService {
  constructor(private readonly prisma: PrismaService) {}

  private validateParams(params: DetailRevenueQueryParams): {
    startDate: string;
    endDate: string;
    customerId: string | null;
    billingStatus: DetailRevenueBillingStatusFilter;
  } {
    const startDate = (params.startDate ?? '').trim().slice(0, 10);
    const endDate = (params.endDate ?? '').trim().slice(0, 10);

    if (!ISO_DATE_RE.test(startDate) || !ISO_DATE_RE.test(endDate)) {
      throw new BadRequestException(
        'Format startDate dan endDate harus YYYY-MM-DD (contoh: 2025-04-01).',
      );
    }
    if (endDate < startDate) {
      throw new BadRequestException(
        'endDate tidak boleh lebih awal dari startDate.',
      );
    }

    const rawStatus = (params.billingStatus ?? 'ALL').toUpperCase();
    const billingStatus: DetailRevenueBillingStatusFilter =
      DETAIL_REVENUE_BILLING_FILTERS.includes(
        rawStatus as DetailRevenueBillingStatusFilter,
      )
        ? (rawStatus as DetailRevenueBillingStatusFilter)
        : 'ALL';

    const customerId = params.customerId?.trim() || null;

    return { startDate, endDate, customerId, billingStatus };
  }

  private allocateBuckets(
    buckets: Array<{ monthKey: string; amount: number }>,
    monthKeySet: Set<string>,
    firstMonthKey: string,
    lastMonthKey: string,
    allMonthKeys: string[],
  ): {
    lastPeriodAmount: number;
    monthlyRevenue: Record<string, number>;
    unearnedIncomeAmount: number;
  } {
    const monthlyRevenue: Record<string, number> = {};
    for (const k of allMonthKeys) {
      monthlyRevenue[k] = 0;
    }
    let lastPeriodAmount = 0;
    let unearnedIncomeAmount = 0;

    for (const b of buckets) {
      const amt = Math.round(b.amount);
      if (amt === 0) continue;
      if (b.monthKey < firstMonthKey) {
        lastPeriodAmount += amt;
      } else if (b.monthKey > lastMonthKey) {
        unearnedIncomeAmount += amt;
      } else if (monthKeySet.has(b.monthKey)) {
        monthlyRevenue[b.monthKey] = (monthlyRevenue[b.monthKey] ?? 0) + amt;
      }
    }

    return { lastPeriodAmount, monthlyRevenue, unearnedIncomeAmount };
  }

  async getDetailRevenueReport(
    params: DetailRevenueQueryParams,
  ): Promise<DetailRevenueReportDto> {
    const { startDate, endDate, customerId, billingStatus } =
      this.validateParams(params);

    const monthColumns = buildMonthColumnsForRange(startDate, endDate);
    if (monthColumns.length === 0) {
      throw new BadRequestException('Rentang periode laporan tidak valid.');
    }

    const allMonthKeys = monthColumns.map((c) => c.key);
    const monthKeySet = new Set(allMonthKeys);
    const firstMonthKey = allMonthKeys[0];
    const lastMonthKey = allMonthKeys[allMonthKeys.length - 1];
    const cutoffDate = new Date().toISOString().slice(0, 10);

    const [deliveryOrders, charges, timesheets, approvedInvoiceLines] =
      await Promise.all([
        this.prisma.opsDeliveryOrder.findMany({
          where: {
            deletedAt: null,
            status: {
              in: [DeliveryOrderStatus.DELIVERED, DeliveryOrderStatus.RETURNED],
            },
            ...(customerId ? { salesOrder: { customerId } } : {}),
          },
          include: {
            equipment: true,
            salesOrder: {
              include: {
                customer: true,
                quotation: { select: { quotationNo: true } },
                items: {
                  include: {
                    product: { select: { productRole: true } },
                  },
                  orderBy: { sequenceNo: 'asc' },
                },
              },
            },
          },
        }),
        this.prisma.comSalesOrderCharge.findMany({
          where: {
            salesOrder: {
              deletedAt: null,
              status: {
                in: [
                  SalesOrderStatus.CONFIRMED,
                  SalesOrderStatus.ACTIVE,
                  SalesOrderStatus.COMPLETED,
                ],
              },
              ...(customerId ? { customerId } : {}),
            },
          },
          include: {
            salesOrder: {
              include: {
                customer: true,
                quotation: { select: { quotationNo: true } },
                deliveryOrders: {
                  where: { deletedAt: null },
                  orderBy: { startDate: 'asc' },
                  take: 1,
                },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.opsTimesheetHeader.findMany({
          where: {
            deletedAt: null,
            status: {
              in: [TimesheetStatus.APPROVED, TimesheetStatus.BILLED],
            },
            ...(customerId ? { salesOrder: { customerId } } : {}),
          },
          include: {
            equipment: true,
            deliveryOrder: { select: { orderedEquipment: true } },
            salesOrder: {
              include: {
                customer: true,
                quotation: { select: { quotationNo: true } },
              },
            },
          },
        }),
        this.prisma.bilInvoiceLine.findMany({
          where: {
            invoice: {
              deletedAt: null,
              status: {
                in: [
                  InvoiceStatus.APPROVED,
                  InvoiceStatus.PARTIALLY_PAID,
                  InvoiceStatus.PAID,
                ],
              },
              ...(customerId ? { customerId } : {}),
            },
          },
          include: {
            invoice: {
              select: {
                invoiceNo: true,
                issueDate: true,
                status: true,
              },
            },
          },
        }),
      ]);

    // Aggregate approved invoice lines (DPP) by sourceType + sourceId
    const invAggMap = new Map<string, ApprovedInvoiceAgg>();
    for (const line of approvedInvoiceLines) {
      if (!line.sourceId) continue;
      const key = `${line.sourceType}:${line.sourceId}`;
      const issueIso = toIsoDate(line.invoice.issueDate, '');
      const existing = invAggMap.get(key) ?? {
        invoiceNos: new Set<string>(),
        invoiceDates: new Set<string>(),
        latestIssueDate: '',
        totalDpp: 0,
      };
      existing.invoiceNos.add(line.invoice.invoiceNo);
      if (issueIso) {
        existing.invoiceDates.add(issueIso);
        if (issueIso > existing.latestIssueDate) {
          existing.latestIssueDate = issueIso;
        }
      }
      existing.totalDpp += Math.round(Number(line.lineSubtotal));
      invAggMap.set(key, existing);
    }

    const overlapsFilter = (
      rowStart: string,
      rowEnd: string,
      invAgg?: ApprovedInvoiceAgg,
    ): boolean => {
      if (rowStart <= endDate && rowEnd >= startDate) return true;
      if (invAgg) {
        for (const invDate of invAgg.invoiceDates) {
          if (invDate >= startDate && invDate <= endDate) return true;
        }
      }
      return false;
    };

    const resolveBillingFields = (
      totalAmount: number,
      periodEnd: string,
      invAgg?: ApprovedInvoiceAgg,
    ): {
      invoiceNo: string;
      invoiceDate: string;
      amountInvoice: number;
      unbilledReceivable: number;
      dueStatus: DetailRevenueDueStatus;
      tsAgingDays: number;
    } => {
      const amountInvoice = invAgg ? Math.round(invAgg.totalDpp) : 0;
      const unbilledReceivable = Math.max(0, totalAmount - amountInvoice);
      const invoiceNo = invAgg
        ? Array.from(invAgg.invoiceNos).sort().join(', ')
        : '';
      const invoiceDate = invAgg?.latestIssueDate ?? '';

      let dueStatus: DetailRevenueDueStatus = 'billed';
      let tsAgingDays = 0;

      if (unbilledReceivable > 0) {
        const aging = diffCalendarDays(periodEnd, cutoffDate);
        if (aging >= 0) {
          dueStatus = 'due';
          tsAgingDays = aging;
        } else {
          dueStatus = 'not due';
          tsAgingDays = 0;
        }
      }

      return {
        invoiceNo,
        invoiceDate,
        amountInvoice,
        unbilledReceivable,
        dueStatus,
        tsAgingDays,
      };
    };

    const candidateRows: DetailRevenueRowDto[] = [];

    // 1. Delivery Orders (Mob / Demob Milestones)
    for (const d of deliveryOrders) {
      const mobAmount = Math.round(Number(d.recognizedMobAmount));
      const demobAmount = Math.round(Number(d.recognizedDemobAmount));
      const totalAmount = mobAmount + demobAmount;
      if (totalAmount <= 0) continue;

      const orderFallback = toIsoDate(d.salesOrder.orderDate, startDate);
      const mobDate = toIsoDate(d.deliveryDate ?? d.startDate, orderFallback);
      const demobDate = toIsoDate(d.returnDate ?? d.endDate, mobDate);
      const periodStart = mobDate <= demobDate ? mobDate : demobDate;
      const periodEnd = demobDate >= mobDate ? demobDate : mobDate;

      const invAgg = invAggMap.get(`MOB_DEMOB_DO:${d.id}`);
      if (!overlapsFilter(periodStart, periodEnd, invAgg)) continue;

      const buckets: Array<{ monthKey: string; amount: number }> = [];
      if (mobAmount > 0) {
        buckets.push({ monthKey: monthKeyFromIso(mobDate), amount: mobAmount });
      }
      if (demobAmount > 0) {
        buckets.push({
          monthKey: monthKeyFromIso(demobDate),
          amount: demobAmount,
        });
      }

      const rev = this.allocateBuckets(
        buckets,
        monthKeySet,
        firstMonthKey,
        lastMonthKey,
        allMonthKeys,
      );
      const billing = resolveBillingFields(totalAmount, periodEnd, invAgg);

      candidateRows.push({
        rowId: `DO-${d.id}`,
        customerNo: 0,
        customerId: d.salesOrder.customerId,
        customerName: d.salesOrder.customer.name,
        tranType: 'DO',
        tranNumber: d.doNo,
        salesPic: d.salesOrder.createdBy || d.salesOrder.picName || '-',
        projectName: d.salesOrder.projectName,
        quotationNo: d.salesOrder.quotation?.quotationNo ?? d.salesOrder.soNo,
        poClientNo: d.salesOrder.customerPoNo || '',
        eqType: d.orderedEquipment || d.equipment.category,
        eqCode: `${d.equipment.code} / ${d.equipment.model}`,
        periodStart,
        periodEnd,
        mobAmount,
        demobAmount,
        rentalEqQty: 0,
        rentalEqPrice: 0,
        rentalEqAmount: 0,
        rentalOpQty: 0,
        rentalOpPrice: 0,
        rentalOpAmount: 0,
        rentalTotal: 0,
        otEqQty: 0,
        otEqPrice: 0,
        otEqAmount: 0,
        otOpQty: 0,
        otOpPrice: 0,
        otOpAmount: 0,
        otTotal: 0,
        nonDoubleRental: totalAmount,
        doubleRental: 0,
        serviceAmount: 0,
        otherAmount: 0,
        totalAmount,
        ...billing,
        ...rev,
      });
    }

    // 2. Sales Order Additional Charges (CS — Manpower, Mess, Steel Plate, Other)
    const chargeSeqBySo = new Map<string, number>();
    for (const chg of charges) {
      const totalAmount = Math.round(Number(chg.lineSubtotal));
      if (totalAmount <= 0) continue;

      const seq = (chargeSeqBySo.get(chg.salesOrderId) ?? 0) + 1;
      chargeSeqBySo.set(chg.salesOrderId, seq);

      const firstDo = chg.salesOrder.deliveryOrders[0];
      const orderDateIso = toIsoDate(chg.salesOrder.orderDate, startDate);
      const periodStart = toIsoDate(
        firstDo?.deliveryDate ?? firstDo?.startDate,
        orderDateIso,
      );
      const rawEnd = toIsoDate(
        firstDo?.returnDate ?? firstDo?.endDate,
        periodStart,
      );
      const periodEnd = rawEnd >= periodStart ? rawEnd : periodStart;

      const invAgg = invAggMap.get(`ADDITIONAL_CHARGE:${chg.id}`);
      if (!overlapsFilter(periodStart, periodEnd, invAgg)) continue;

      const prorataBuckets = splitAmountByCalendarDays(
        totalAmount,
        periodStart,
        periodEnd,
      ).map((b) => ({
        monthKey: `${b.year}-${String(b.month).padStart(2, '0')}`,
        amount: b.amount,
      }));

      const rev = this.allocateBuckets(
        prorataBuckets,
        monthKeySet,
        firstMonthKey,
        lastMonthKey,
        allMonthKeys,
      );
      const billing = resolveBillingFields(totalAmount, periodEnd, invAgg);

      const isMobDemob = chg.chargeType === ChargeType.MOB_DEMOB;
      const isService =
        chg.chargeType === ChargeType.MANPOWER ||
        chg.chargeType === ChargeType.MESS_OPERATOR;
      const isOther = !isMobDemob && !isService;

      const soSuffix = chg.salesOrder.soNo.replace(/[^A-Za-z0-9]/g, '').slice(-5);
      const tranNumber = `CS-${soSuffix}-${String(seq).padStart(2, '0')}`;

      candidateRows.push({
        rowId: `CHG-${chg.id}`,
        customerNo: 0,
        customerId: chg.salesOrder.customerId,
        customerName: chg.salesOrder.customer.name,
        tranType: 'CHARGE',
        tranNumber,
        salesPic: chg.salesOrder.createdBy || chg.salesOrder.picName || '-',
        projectName: chg.salesOrder.projectName,
        quotationNo: chg.salesOrder.quotation?.quotationNo ?? chg.salesOrder.soNo,
        poClientNo: chg.salesOrder.customerPoNo || '',
        eqType: chg.description || chg.chargeType.replace(/_/g, ' '),
        eqCode: chg.chargeType.replace(/_/g, ' '),
        periodStart,
        periodEnd,
        mobAmount: isMobDemob ? totalAmount : 0,
        demobAmount: 0,
        rentalEqQty: 0,
        rentalEqPrice: 0,
        rentalEqAmount: 0,
        rentalOpQty: 0,
        rentalOpPrice: 0,
        rentalOpAmount: 0,
        rentalTotal: 0,
        otEqQty: 0,
        otEqPrice: 0,
        otEqAmount: 0,
        otOpQty: 0,
        otOpPrice: 0,
        otOpAmount: 0,
        otTotal: 0,
        nonDoubleRental: isMobDemob ? totalAmount : 0,
        doubleRental: 0,
        serviceAmount: isService ? totalAmount : 0,
        otherAmount: isOther ? totalAmount : 0,
        totalAmount,
        ...billing,
        ...rev,
      });
    }

    // 3. Timesheets (APPROVED & BILLED) — Pure Calendar Day Prorata [Start..End]
    for (const ts of timesheets) {
      const periodStart = toIsoDate(ts.startDate, startDate);
      const periodEnd = toIsoDate(ts.endDate, periodStart);
      const invAgg = invAggMap.get(`TIMESHEET:${ts.id}`);
      if (!overlapsFilter(periodStart, periodEnd, invAgg)) continue;

      const billableNormal = Number(ts.billableNormalHours);
      const otHours = Number(ts.totalOvertimeHours);
      const eqRate = Number(ts.equipmentRate);
      const opRate = Number(ts.operatorRate);
      const eqOtRate = Number(ts.equipmentOtRate);
      const opOtRate = Number(ts.operatorOtRate);

      const rentalEqAmount = Math.round(billableNormal * eqRate);
      const rentalOpAmount = Math.round(billableNormal * opRate);
      const rentalTotal = rentalEqAmount + rentalOpAmount;

      const otEqAmount = Math.round(otHours * eqOtRate);
      const otOpAmount = Math.round(otHours * opOtRate);
      const otTotal = otEqAmount + otOpAmount;

      const storedTotal = Math.round(Number(ts.amountTotal));
      const totalAmount = storedTotal > 0 ? storedTotal : rentalTotal + otTotal;
      if (totalAmount <= 0) continue;

      const prorataBuckets = splitAmountByCalendarDays(
        totalAmount,
        periodStart,
        periodEnd,
      ).map((b) => ({
        monthKey: `${b.year}-${String(b.month).padStart(2, '0')}`,
        amount: b.amount,
      }));

      const rev = this.allocateBuckets(
        prorataBuckets,
        monthKeySet,
        firstMonthKey,
        lastMonthKey,
        allMonthKeys,
      );
      const billing = resolveBillingFields(totalAmount, periodEnd, invAgg);

      candidateRows.push({
        rowId: `TS-${ts.id}`,
        customerNo: 0,
        customerId: ts.salesOrder.customerId,
        customerName: ts.salesOrder.customer.name,
        tranType: 'TS',
        tranNumber: ts.tsNo,
        salesPic: ts.salesOrder.createdBy || ts.salesOrder.picName || '-',
        projectName: ts.salesOrder.projectName,
        quotationNo: ts.salesOrder.quotation?.quotationNo ?? ts.salesOrder.soNo,
        poClientNo: ts.salesOrder.customerPoNo || '',
        eqType: ts.deliveryOrder?.orderedEquipment || ts.equipment.category,
        eqCode: `${ts.equipment.code} / ${ts.equipment.model}`,
        periodStart,
        periodEnd,
        mobAmount: 0,
        demobAmount: 0,
        rentalEqQty: eqRate > 0 ? billableNormal : 0,
        rentalEqPrice: eqRate,
        rentalEqAmount,
        rentalOpQty: opRate > 0 ? billableNormal : 0,
        rentalOpPrice: opRate,
        rentalOpAmount,
        rentalTotal,
        otEqQty: otHours > 0 && eqOtRate > 0 ? otHours : 0,
        otEqPrice: eqOtRate,
        otEqAmount,
        otOpQty: otHours > 0 && opOtRate > 0 ? otHours : 0,
        otOpPrice: opOtRate,
        otOpAmount,
        otTotal,
        nonDoubleRental: totalAmount,
        doubleRental: 0,
        serviceAmount: 0,
        otherAmount: 0,
        totalAmount,
        ...billing,
        ...rev,
      });
    }

    // 4. DRY Rental Fixed Contract Revenue (Invoiced via FIXED_CONTRACT + Unbilled Contract Prorata)
    const deliveryOrderById = new Map(deliveryOrders.map((d) => [d.id, d]));
    const approvedDryRangesByDo = new Map<
      string,
      Array<{ periodStart: string; periodEnd: string }>
    >();

    // 4A. Approved DRY Fixed Contract Invoice Lines (Invoiced)
    for (const line of approvedInvoiceLines) {
      if (
        line.sourceType !== InvoiceLineSource.FIXED_CONTRACT ||
        !line.sourceId
      ) {
        continue;
      }
      const d = deliveryOrderById.get(line.sourceId);
      if (!d) continue;

      const fallbackDate = toIsoDate(
        d.startDate ?? d.deliveryDate ?? line.invoice.issueDate,
        startDate,
      );
      const periodStart = toIsoDate(line.periodStart, fallbackDate);
      const rawEnd = toIsoDate(line.periodEnd, periodStart);
      const periodEnd = rawEnd >= periodStart ? rawEnd : periodStart;

      const list = approvedDryRangesByDo.get(d.id) ?? [];
      list.push({ periodStart, periodEnd });
      approvedDryRangesByDo.set(d.id, list);

      const totalAmount = Math.round(Number(line.lineSubtotal));
      if (totalAmount <= 0) continue;

      const issueIso = toIsoDate(line.invoice.issueDate, '');
      const lineInvAgg: ApprovedInvoiceAgg = {
        invoiceNos: new Set([line.invoice.invoiceNo]),
        invoiceDates: new Set(issueIso ? [issueIso] : []),
        latestIssueDate: issueIso,
        totalDpp: totalAmount,
      };
      if (!overlapsFilter(periodStart, periodEnd, lineInvAgg)) continue;

      const prorataBuckets = splitAmountByCalendarDays(
        totalAmount,
        periodStart,
        periodEnd,
      ).map((b) => ({
        monthKey: `${b.year}-${String(b.month).padStart(2, '0')}`,
        amount: b.amount,
      }));

      const rev = this.allocateBuckets(
        prorataBuckets,
        monthKeySet,
        firstMonthKey,
        lastMonthKey,
        allMonthKeys,
      );
      const billing = resolveBillingFields(totalAmount, periodEnd, lineInvAgg);

      candidateRows.push({
        rowId: `DRY-INV-${line.id}`,
        customerNo: 0,
        customerId: d.salesOrder.customerId,
        customerName: d.salesOrder.customer.name,
        tranType: 'DRY',
        tranNumber: `${d.doNo} · DRY`,
        salesPic: d.salesOrder.createdBy || d.salesOrder.picName || '-',
        projectName: d.salesOrder.projectName,
        quotationNo: d.salesOrder.quotation?.quotationNo ?? d.salesOrder.soNo,
        poClientNo: d.salesOrder.customerPoNo || '',
        eqType: d.orderedEquipment || d.equipment.category,
        eqCode: `${d.equipment.code} / ${d.equipment.model}`,
        periodStart,
        periodEnd,
        mobAmount: 0,
        demobAmount: 0,
        rentalEqQty: Number(line.quantity) || 1,
        rentalEqPrice: Math.round(Number(line.unitRate)),
        rentalEqAmount: totalAmount,
        rentalOpQty: 0,
        rentalOpPrice: 0,
        rentalOpAmount: 0,
        rentalTotal: totalAmount,
        otEqQty: 0,
        otEqPrice: 0,
        otEqAmount: 0,
        otOpQty: 0,
        otOpPrice: 0,
        otOpAmount: 0,
        otTotal: 0,
        nonDoubleRental: totalAmount,
        doubleRental: 0,
        serviceAmount: 0,
        otherAmount: 0,
        totalAmount,
        ...billing,
        ...rev,
      });
    }

    // 4B. Unbilled DRY Rental Contract Periods (DELIVERED/RETURNED DRY DOs minus Approved FIXED_CONTRACT ranges)
    for (const d of deliveryOrders) {
      if (d.salesOrder.rentalScheme !== 'DRY') continue;

      const contractStart = toIsoDate(d.startDate ?? d.deliveryDate, '');
      if (!contractStart) continue;

      const rawContractEnd = toIsoDate(d.returnDate ?? d.endDate, '');
      const contractEnd =
        rawContractEnd && rawContractEnd >= contractStart
          ? rawContractEnd
          : cutoffDate >= contractStart
            ? cutoffDate
            : contractStart;

      const billedRanges = approvedDryRangesByDo.get(d.id) ?? [];
      const unbilledSegments = subtractDateRanges(
        contractStart,
        contractEnd,
        billedRanges,
      );
      if (unbilledSegments.length === 0) continue;

      const seqItems = d.salesOrder.items.filter(
        (item) => item.sequenceNo === d.sequenceNo,
      );
      const matchedSoLine =
        seqItems.find(
          (item) => item.product?.productRole === ProductRole.EQUIPMENT_RENTAL,
        ) ??
        seqItems.find(
          (item) =>
            !item.requiresTimesheet && !/mob|demob/i.test(item.productLabel),
        ) ??
        d.salesOrder.items.find(
          (item) => item.product?.productRole === ProductRole.EQUIPMENT_RENTAL,
        ) ??
        d.salesOrder.items[0];

      const baseRate = Number(matchedSoLine?.unitRate ?? 0);
      const uom = matchedSoLine?.uom ?? 'MONTHLY';
      if (baseRate <= 0) continue;

      unbilledSegments.forEach((seg, segIdx) => {
        if (!overlapsFilter(seg.periodStart, seg.periodEnd)) return;

        const calc = calculateDryRentalPeriodAmount(
          baseRate,
          uom,
          seg.periodStart,
          seg.periodEnd,
        );
        if (calc.amount <= 0) return;

        const prorataBuckets = splitAmountByCalendarDays(
          calc.amount,
          seg.periodStart,
          seg.periodEnd,
        ).map((b) => ({
          monthKey: `${b.year}-${String(b.month).padStart(2, '0')}`,
          amount: b.amount,
        }));

        const rev = this.allocateBuckets(
          prorataBuckets,
          monthKeySet,
          firstMonthKey,
          lastMonthKey,
          allMonthKeys,
        );
        const billing = resolveBillingFields(calc.amount, seg.periodEnd);

        candidateRows.push({
          rowId: `DRY-UNB-${d.id}-${segIdx}`,
          customerNo: 0,
          customerId: d.salesOrder.customerId,
          customerName: d.salesOrder.customer.name,
          tranType: 'DRY',
          tranNumber: `${d.doNo} · DRY`,
          salesPic: d.salesOrder.createdBy || d.salesOrder.picName || '-',
          projectName: d.salesOrder.projectName,
          quotationNo: d.salesOrder.quotation?.quotationNo ?? d.salesOrder.soNo,
          poClientNo: d.salesOrder.customerPoNo || '',
          eqType: d.orderedEquipment || d.equipment.category,
          eqCode: `${d.equipment.code} / ${d.equipment.model}`,
          periodStart: seg.periodStart,
          periodEnd: seg.periodEnd,
          mobAmount: 0,
          demobAmount: 0,
          rentalEqQty: calc.quantity,
          rentalEqPrice: Math.round(baseRate),
          rentalEqAmount: calc.amount,
          rentalOpQty: 0,
          rentalOpPrice: 0,
          rentalOpAmount: 0,
          rentalTotal: calc.amount,
          otEqQty: 0,
          otEqPrice: 0,
          otEqAmount: 0,
          otOpQty: 0,
          otOpPrice: 0,
          otOpAmount: 0,
          otTotal: 0,
          nonDoubleRental: calc.amount,
          doubleRental: 0,
          serviceAmount: 0,
          otherAmount: 0,
          totalAmount: calc.amount,
          ...billing,
          ...rev,
        });
      });
    }

    // Apply billingStatus filter
    const filteredRows = candidateRows.filter((row) => {
      if (billingStatus === 'UNBILLED') return row.unbilledReceivable > 0;
      if (billingStatus === 'INVOICED') return row.amountInvoice > 0;
      return true;
    });

    // Sort: Customer Name (A-Z) -> Tran Type (DO -> CHARGE -> TS) -> Start Date -> Tran Number
    filteredRows.sort((a, b) => {
      const custCmp = a.customerName.localeCompare(b.customerName, 'en', {
        sensitivity: 'base',
      });
      if (custCmp !== 0) return custCmp;
      const typeCmp =
        TRAN_TYPE_SORT_ORDER[a.tranType] - TRAN_TYPE_SORT_ORDER[b.tranType];
      if (typeCmp !== 0) return typeCmp;
      const startCmp = a.periodStart.localeCompare(b.periodStart);
      if (startCmp !== 0) return startCmp;
      return a.tranNumber.localeCompare(b.tranNumber);
    });

    // Assign customerNo per unique Customer (Odoo style grouping)
    const customerNumberMap = new Map<string, number>();
    let nextCustomerNo = 1;
    for (const row of filteredRows) {
      let custNo = customerNumberMap.get(row.customerId);
      if (custNo === undefined) {
        custNo = nextCustomerNo++;
        customerNumberMap.set(row.customerId, custNo);
      }
      row.customerNo = custNo;
    }

    // Aggregate summary
    const summaryMonthly: Record<string, number> = {};
    for (const k of allMonthKeys) {
      summaryMonthly[k] = 0;
    }

    const summary: DetailRevenueSummaryDto = {
      totalRows: filteredRows.length,
      totalCustomers: customerNumberMap.size,
      mobAmount: 0,
      demobAmount: 0,
      rentalEqAmount: 0,
      rentalOpAmount: 0,
      rentalTotal: 0,
      otEqAmount: 0,
      otOpAmount: 0,
      otTotal: 0,
      nonDoubleRental: 0,
      doubleRental: 0,
      serviceAmount: 0,
      otherAmount: 0,
      totalAmount: 0,
      amountInvoice: 0,
      unbilledReceivable: 0,
      lastPeriodAmount: 0,
      monthlyRevenue: summaryMonthly,
      unearnedIncomeAmount: 0,
    };

    for (const row of filteredRows) {
      summary.mobAmount += row.mobAmount;
      summary.demobAmount += row.demobAmount;
      summary.rentalEqAmount += row.rentalEqAmount;
      summary.rentalOpAmount += row.rentalOpAmount;
      summary.rentalTotal += row.rentalTotal;
      summary.otEqAmount += row.otEqAmount;
      summary.otOpAmount += row.otOpAmount;
      summary.otTotal += row.otTotal;
      summary.nonDoubleRental += row.nonDoubleRental;
      summary.doubleRental += row.doubleRental;
      summary.serviceAmount += row.serviceAmount;
      summary.otherAmount += row.otherAmount;
      summary.totalAmount += row.totalAmount;
      summary.amountInvoice += row.amountInvoice;
      summary.unbilledReceivable += row.unbilledReceivable;
      summary.lastPeriodAmount += row.lastPeriodAmount;
      summary.unearnedIncomeAmount += row.unearnedIncomeAmount;
      for (const k of allMonthKeys) {
        summary.monthlyRevenue[k] =
          (summary.monthlyRevenue[k] ?? 0) + (row.monthlyRevenue[k] ?? 0);
      }
    }

    return {
      filterStart: startDate,
      filterEnd: endDate,
      cutoffDate,
      customerId,
      billingStatus,
      generatedAt: new Date().toISOString(),
      monthColumns,
      rows: filteredRows,
      summary,
    };
  }

  async exportDetailRevenueExcel(
    params: DetailRevenueQueryParams,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const report = await this.getDetailRevenueReport(params);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'ApexFleet RMS';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Detail Revenue', {
      views: [{ state: 'frozen', xSplit: 3, ySplit: 6 }],
    });

    const totalCols = 38 + 1 + report.monthColumns.length + 1;
    const lastColLetter = columnIndexToLetter(totalCols);

    // Row 1-2: Title & Period Banner
    sheet.mergeCells(`A1:${lastColLetter}1`);
    const titleCell = sheet.getCell('A1');
    titleCell.value = 'APEXFLEET RMS — DETAIL REVENUE REPORT (PSAK 72 / ODOO FORMAT)';
    titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF0F172A' } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
    sheet.getRow(1).height = 24;

    sheet.mergeCells(`A2:${lastColLetter}2`);
    const subCell = sheet.getCell('A2');
    subCell.value = `Period: ${formatExcelDateDisplay(report.filterStart)} s/d ${formatExcelDateDisplay(report.filterEnd)}  |  Billing Filter: ${report.billingStatus}  |  Cutoff Aging: ${formatExcelDateDisplay(report.cutoffDate)}  |  Rows: ${report.summary.totalRows}`;
    subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
    sheet.getRow(2).height = 18;
    sheet.getRow(3).height = 8;

    // 3-Tier Header Rows: Rows 4, 5, 6
    const thinBorder: Partial<ExcelJS.Borders> = {
      top: { style: 'thin', color: { argb: 'FF94A3B8' } },
      left: { style: 'thin', color: { argb: 'FF94A3B8' } },
      bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
      right: { style: 'thin', color: { argb: 'FF94A3B8' } },
    };

    const headerBlueFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFD9E1F2' },
    };
    const headerSubFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE8EEF8' },
    };
    const headerRevenueFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFDCE6F2' },
    };

    const identityHeaders = [
      'NO.',
      'CUST. NAME',
      'TRAN. NUMBER',
      'SALES PIC',
      'PROJECT NAME',
      'QUOTATION NO.',
      'PO CLIENT NO.',
      'EQ TYPE',
      'EQ CODE',
    ];

    identityHeaders.forEach((label, idx) => {
      const col = idx + 1;
      const letter = columnIndexToLetter(col);
      sheet.mergeCells(`${letter}4:${letter}6`);
      const c = sheet.getCell(`${letter}4`);
      c.value = label;
    });

    // PERIOD (Cols 10-11: J-K)
    sheet.mergeCells('J4:K5');
    sheet.getCell('J4').value = 'PERIOD';
    sheet.getCell('J6').value = 'Start';
    sheet.getCell('K6').value = 'End';

    // Amount (Cols 12-32: L-AF)
    sheet.mergeCells('L4:AF4');
    sheet.getCell('L4').value = 'Amount';

    sheet.mergeCells('L5:L6');
    sheet.getCell('L5').value = 'MOB';
    sheet.mergeCells('M5:M6');
    sheet.getCell('M5').value = 'DEMOB';

    // RENTAL (Cols 14-20: N-T)
    sheet.mergeCells('N5:T5');
    sheet.getCell('N5').value = 'RENTAL';
    const rentalSub = [
      'Month/Days/Hours',
      'Price',
      'Equipment',
      'Month/Days/Hours',
      'Price',
      'Operator',
      'TOTAL',
    ];
    rentalSub.forEach((lbl, i) => {
      sheet.getCell(6, 14 + i).value = lbl;
    });

    // OVERTIME (Cols 21-27: U-AA)
    sheet.mergeCells('U5:AA5');
    sheet.getCell('U5').value = 'OVERTIME';
    const otSub = [
      'Month/Days/Hours',
      'Price',
      'Equipment',
      'Month/Days/Hours',
      'Price',
      'Operator',
      'TOTAL',
    ];
    otSub.forEach((lbl, i) => {
      sheet.getCell(6, 21 + i).value = lbl;
    });

    // Category Summary (Cols 28-32: AB-AF)
    const catHeaders = [
      'Non Double Rental',
      'Double Rental',
      'Service',
      'OTHER',
      'TOTAL',
    ];
    catHeaders.forEach((lbl, i) => {
      const letter = columnIndexToLetter(28 + i);
      sheet.mergeCells(`${letter}5:${letter}6`);
      sheet.getCell(`${letter}5`).value = lbl;
    });

    // Billing & Aging (Cols 33-38: AG-AL)
    const billingHeaders = [
      'INVOICE NO.',
      'INVOICE DATE',
      'AMOUNT INVOICE',
      'UNBILLED RECEIVABLE',
      'Due date to bill',
      'T/S AGING',
    ];
    billingHeaders.forEach((lbl, i) => {
      const letter = columnIndexToLetter(33 + i);
      sheet.mergeCells(`${letter}4:${letter}6`);
      sheet.getCell(`${letter}4`).value = lbl;
    });

    // REVENUE (Cols 39..totalCols)
    const revStartLetter = columnIndexToLetter(39);
    sheet.mergeCells(`${revStartLetter}4:${lastColLetter}5`);
    sheet.getCell(`${revStartLetter}4`).value = 'REVENUE';
    sheet.getCell(6, 39).value = 'Last Period';
    report.monthColumns.forEach((col, idx) => {
      sheet.getCell(6, 40 + idx).value = col.label;
    });
    sheet.getCell(6, 40 + report.monthColumns.length).value = 'Unearned Income';

    // Style all header rows (4..6)
    [4, 5, 6].forEach((rIdx) => {
      const row = sheet.getRow(rIdx);
      row.height = rIdx === 6 ? 28 : 20;
      for (let c = 1; c <= totalCols; c++) {
        const cell = row.getCell(c);
        cell.font = {
          name: 'Calibri',
          size: 9,
          bold: true,
          color: { argb: 'FF0F172A' },
        };
        cell.alignment = {
          vertical: 'middle',
          horizontal: 'center',
          wrapText: true,
        };
        cell.border = thinBorder;
        if (c >= 39) {
          cell.fill = headerRevenueFill;
        } else if (rIdx === 6 && c >= 14 && c <= 27) {
          cell.fill = headerSubFill;
        } else {
          cell.fill = headerBlueFill;
        }
      }
    });

    // Populate Data Rows (starting Row 7)
    const dataStartRow = 7;
    const currencyCols = new Set<number>([
      12, 13, 15, 16, 18, 19, 20, 22, 23, 25, 26, 27, 28, 29, 30, 31, 32, 35,
      36,
    ]);
    for (let c = 39; c <= totalCols; c++) {
      currencyCols.add(c);
    }
    const qtyCols = new Set<number>([14, 17, 21, 24]);

    report.rows.forEach((item, idx) => {
      const rowNum = dataStartRow + idx;
      const values: Array<string | number> = [
        item.customerNo,
        item.customerName,
        item.tranNumber,
        item.salesPic,
        item.projectName,
        item.quotationNo,
        item.poClientNo,
        item.eqType,
        item.eqCode,
        formatExcelDateDisplay(item.periodStart),
        formatExcelDateDisplay(item.periodEnd),
        item.mobAmount || 0,
        item.demobAmount || 0,
        item.rentalEqQty || 0,
        item.rentalEqPrice || 0,
        item.rentalEqAmount || 0,
        item.rentalOpQty || 0,
        item.rentalOpPrice || 0,
        item.rentalOpAmount || 0,
        item.rentalTotal || 0,
        item.otEqQty || 0,
        item.otEqPrice || 0,
        item.otEqAmount || 0,
        item.otOpQty || 0,
        item.otOpPrice || 0,
        item.otOpAmount || 0,
        item.otTotal || 0,
        item.nonDoubleRental || 0,
        item.doubleRental || 0,
        item.serviceAmount || 0,
        item.otherAmount || 0,
        item.totalAmount || 0,
        item.invoiceNo,
        formatExcelDateDisplay(item.invoiceDate),
        item.amountInvoice || 0,
        item.unbilledReceivable || 0,
        item.dueStatus,
        item.tsAgingDays,
        item.lastPeriodAmount || 0,
        ...report.monthColumns.map((mc) => item.monthlyRevenue[mc.key] ?? 0),
        item.unearnedIncomeAmount || 0,
      ];

      const row = sheet.getRow(rowNum);
      row.height = 18;
      values.forEach((val, vIdx) => {
        const colNum = vIdx + 1;
        const cell = row.getCell(colNum);
        cell.value = val;
        cell.font = { name: 'Calibri', size: 9, color: { argb: 'FF0F172A' } };
        cell.border = {
          top: { style: 'hair', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'hair', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };

        if (currencyCols.has(colNum)) {
          cell.numFmt = '#,##0;(#,##0);"-"';
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
        } else if (qtyCols.has(colNum)) {
          cell.numFmt = '#,##0.##;(#,##0.##);"-"';
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
        } else if (
          colNum === 1 ||
          colNum === 10 ||
          colNum === 11 ||
          colNum === 34 ||
          colNum === 37 ||
          colNum === 38
        ) {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'left' };
        }

        if (colNum === 37) {
          if (item.dueStatus === 'due') {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFFEF3C7' },
            };
            cell.font = {
              name: 'Calibri',
              size: 9,
              bold: true,
              color: { argb: 'FFB45309' },
            };
          } else if (item.dueStatus === 'billed') {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFD1FAE5' },
            };
            cell.font = {
              name: 'Calibri',
              size: 9,
              bold: true,
              color: { argb: 'FF047857' },
            };
          }
        }
      });
    });

    // Grand Total Row with Excel =SUM() formulas
    const dataEndRow = dataStartRow + report.rows.length - 1;
    const totalRowNum =
      report.rows.length > 0 ? dataEndRow + 1 : dataStartRow;
    const totalRow = sheet.getRow(totalRowNum);
    totalRow.height = 22;
    totalRow.getCell(2).value = `GRAND TOTAL (${report.summary.totalRows} Transactions)`;

    const sumCols = new Set<number>([
      12, 13, 16, 19, 20, 23, 26, 27, 28, 29, 30, 31, 32, 35, 36,
    ]);
    for (let c = 39; c <= totalCols; c++) {
      sumCols.add(c);
    }

    for (let c = 1; c <= totalCols; c++) {
      const cell = totalRow.getCell(c);
      if (sumCols.has(c)) {
        if (report.rows.length > 0) {
          const letter = columnIndexToLetter(c);
          cell.value = {
            formula: `SUM(${letter}${dataStartRow}:${letter}${dataEndRow})`,
          };
        } else {
          cell.value = 0;
        }
        cell.numFmt = '#,##0;(#,##0);"-"';
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else if (c === 2) {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: true,
        color: { argb: 'FF0F172A' },
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE2E8F0' },
      };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF475569' } },
        bottom: { style: 'double', color: { argb: 'FF0F172A' } },
        left: { style: 'thin', color: { argb: 'FF94A3B8' } },
        right: { style: 'thin', color: { argb: 'FF94A3B8' } },
      };
    }

    // Set sensible column widths
    const widths: Record<number, number> = {
      1: 6,
      2: 34,
      3: 15,
      4: 14,
      5: 24,
      6: 18,
      7: 16,
      8: 22,
      9: 24,
      10: 12,
      11: 12,
      12: 14,
      13: 14,
      14: 10,
      15: 13,
      16: 15,
      17: 10,
      18: 13,
      19: 15,
      20: 16,
      21: 10,
      22: 13,
      23: 14,
      24: 10,
      25: 13,
      26: 14,
      27: 15,
      28: 16,
      29: 14,
      30: 14,
      31: 14,
      32: 16,
      33: 18,
      34: 13,
      35: 16,
      36: 18,
      37: 12,
      38: 10,
    };
    for (let c = 1; c <= totalCols; c++) {
      sheet.getColumn(c).width = widths[c] ?? 15;
    }

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const filename = `Detail_Revenue_${report.filterStart}_to_${report.filterEnd}.xlsx`;

    return { buffer, filename };
  }
}

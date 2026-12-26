import type { DocumentApprovalStateDto } from './approval.types';

export const ACCOUNT_TYPES = [
  'ASSET',
  'LIABILITY',
  'EQUITY',
  'REVENUE',
  'EXPENSE',
] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const NORMAL_BALANCES = ['DEBIT', 'CREDIT'] as const;
export type NormalBalance = (typeof NORMAL_BALANCES)[number];

export const ACCOUNTING_PERIOD_STATUSES = ['OPEN', 'CLOSED'] as const;
export type AccountingPeriodStatus =
  (typeof ACCOUNTING_PERIOD_STATUSES)[number];

export const INVOICE_STATUSES = [
  'DRAFT',
  'APPROVED',
  'PARTIALLY_PAID',
  'PAID',
  'VOID',
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const INVOICE_LINE_SOURCES = [
  'TIMESHEET',
  'MOB_DEMOB_DO',
  'FIXED_CONTRACT',
  'ADDITIONAL_CHARGE',
] as const;
export type InvoiceLineSource = (typeof INVOICE_LINE_SOURCES)[number];

export interface CoaDto {
  id: string;
  code: string;
  name: string;
  accountType: AccountType;
  normalBalance: NormalBalance;
  isSystem: boolean;
  isActive: boolean;
}

export interface AccountingPeriodDto {
  id: string;
  year: number;
  month: number;
  label: string;
  status: AccountingPeriodStatus;
  closedBy: string | null;
  closedAt: string | null;
}

export interface JournalLineDto {
  id: string;
  coaId: string;
  coaCode: string;
  coaName: string;
  equipmentId: string | null;
  equipmentCode: string | null;
  description: string;
  debit: number;
  credit: number;
}

export interface JournalEntryDto {
  id: string;
  journalNo: string;
  entryDate: string;
  periodId: string;
  periodLabel: string;
  sourceModule: string;
  sourceId: string | null;
  referenceNo: string;
  description: string;
  status: 'POSTED' | 'REVERSED';
  totalDebit: number;
  totalCredit: number;
  createdBy: string;
  createdAt: string;
  lines: JournalLineDto[];
}

export interface InvoiceLineDto {
  id: string;
  sourceType: InvoiceLineSource;
  sourceId: string | null;
  equipmentId: string | null;
  equipmentCode: string | null;
  description: string;
  periodStart: string | null;
  periodEnd: string | null;
  incomeAccountCode: string;
  isPph23Object: boolean;
  quantity: number;
  unitLabel: string;
  unitRate: number;
  lineSubtotal: number;
}

export interface InvoiceRevenueScheduleDto {
  id: string;
  equipmentId: string | null;
  recognitionYear: number;
  recognitionMonth: number;
  recognitionDate: string;
  periodLabel: string;
  incomeAccountCode: string;
  basisMethod: string;
  daysInMonth: number;
  totalPeriodDays: number;
  amount: number;
  status: 'SCHEDULED' | 'RECOGNIZED';
  journalId: string | null;
  notes: string;
}

export interface InvoiceDto {
  id: string;
  invoiceNo: string;
  salesOrderId: string;
  salesOrderNo: string;
  customerPoNo: string;
  paymentTerm: string;
  rentalScheme: 'WET' | 'DRY';
  customerId: string;
  customerName: string;
  customerNpwp: string;
  customerAddress: string;
  projectName: string;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  dppAmount: number;
  ppnRate: number;
  ppnAmount: number;
  grandTotal: number;
  pph23Estimated: number;
  paidAmount: number;
  notes: string;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  lines: InvoiceLineDto[];
  revenueSchedules: InvoiceRevenueScheduleDto[];
  approvalState?: DocumentApprovalStateDto;
}

export interface DryRentalBillingItemInput {
  deliveryOrderId: string;
  periodStart: string;
  periodEnd: string;
  amountOverride?: number;
  notes?: string;
}

export interface DryRentalBilledRange {
  invoiceId: string;
  invoiceNo: string;
  status: InvoiceStatus;
  periodStart: string;
  periodEnd: string;
  amount: number;
}

export interface DryRentalCalcResult {
  amount: number;
  totalDays: number;
  quantity: number;
  unitLabel: string;
  basisSummary: string;
  isFullCycle: boolean;
}

export interface GenerateInvoicePayload {
  salesOrderId: string;
  issueDate: string;
  dueDate: string;
  timesheetIds?: string[];
  deliveryOrderIds?: string[];
  dryRentalItems?: DryRentalBillingItemInput[];
  includeAdditionalCharges?: boolean;
  notes?: string;
}

export interface MonthlyRevenueBucket {
  year: number;
  month: number;
  periodLabel: string;
  recognitionDate: string;
  daysInMonth: number;
  totalPeriodDays: number;
  amount: number;
  basisMethod: 'ACTUAL_DAILY_HOURS' | 'CALENDAR_DAY_PRORATA' | 'EVENT_DATE';
}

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

function lastDayOfMonthIso(year: number, month: number): string {
  const d = new Date(Date.UTC(year, month, 0));
  return d.toISOString().slice(0, 10);
}

/**
 * Splits a fixed/prorata amount across calendar months based on exact number of calendar days
 * in each month between [startDate, endDate] inclusive. Guarantees SUM(buckets) === totalAmount.
 */
export function splitAmountByCalendarDays(
  totalAmount: number,
  startDateIso: string,
  endDateIso: string,
): MonthlyRevenueBucket[] {
  const safeTotal = Math.round(Math.max(0, Number(totalAmount) || 0));
  if (safeTotal <= 0) return [];

  const start = new Date(`${startDateIso.slice(0, 10)}T00:00:00.000Z`);
  const end = new Date(`${endDateIso.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [];
  }

  const dayCounts = new Map<string, { year: number; month: number; days: number }>();
  let totalDays = 0;
  for (
    let cur = new Date(start.getTime());
    cur <= end;
    cur = new Date(cur.getTime() + 24 * 60 * 60 * 1000)
  ) {
    const y = cur.getUTCFullYear();
    const m = cur.getUTCMonth() + 1;
    const key = `${y}-${String(m).padStart(2, '0')}`;
    const existing = dayCounts.get(key);
    if (existing) {
      existing.days += 1;
    } else {
      dayCounts.set(key, { year: y, month: m, days: 1 });
    }
    totalDays += 1;
  }

  const entries = Array.from(dayCounts.values());
  const buckets: MonthlyRevenueBucket[] = [];
  let allocated = 0;

  entries.forEach((entry, idx) => {
    const isLast = idx === entries.length - 1;
    const amount = isLast
      ? safeTotal - allocated
      : Math.round((safeTotal * entry.days) / totalDays);
    allocated += amount;

    buckets.push({
      year: entry.year,
      month: entry.month,
      periodLabel: `${MONTH_SHORT[entry.month - 1]} ${entry.year}`,
      recognitionDate: lastDayOfMonthIso(entry.year, entry.month),
      daysInMonth: entry.days,
      totalPeriodDays: totalDays,
      amount,
      basisMethod: 'CALENDAR_DAY_PRORATA',
    });
  });

  return buckets;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseIsoUtc(iso: string): Date | null {
  const clean = iso.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  const d = new Date(`${clean}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatUtcIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDaysUtc(d: Date, days: number): Date {
  return new Date(d.getTime() + days * MS_PER_DAY);
}

function daysInUtcMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function addMonthsClampedUtc(start: Date, months: number): Date {
  const targetYear = start.getUTCFullYear() + Math.floor((start.getUTCMonth() + months) / 12);
  const targetMonth0 = (start.getUTCMonth() + months) % 12;
  const maxDay = daysInUtcMonth(targetYear, targetMonth0 + 1);
  const clampedDay = Math.min(start.getUTCDate(), maxDay);
  return new Date(Date.UTC(targetYear, targetMonth0, clampedDay));
}

/**
 * Checks whether two inclusive YYYY-MM-DD ranges overlap.
 */
export function dateRangesOverlap(
  aStartIso: string,
  aEndIso: string,
  bStartIso: string,
  bEndIso: string,
): boolean {
  const aS = aStartIso.slice(0, 10);
  const aE = aEndIso.slice(0, 10);
  const bS = bStartIso.slice(0, 10);
  const bE = bEndIso.slice(0, 10);
  return aS <= bE && bS <= aE;
}

/**
 * Calculates DRY fixed rental fee for [startDateIso, endDateIso] inclusive based on SO Order Line rate & UOM.
 * - MONTHLY:
 *   * Exact 1+ full cycles (calendar month 01..end OR rolling anniversary 15 Jan..14 Feb) -> N * unitRate
 *   * Partial period -> exact calendar-day prorata per touched month: sum(daysInMonth / daysInCalendarMonth) * unitRate
 * - DAILY: totalDays * unitRate
 * - WEEKLY: (totalDays / 7) * unitRate
 * - LUMPSUM: unitRate (1x fixed)
 */
export function calculateDryRentalPeriodAmount(
  unitRate: number,
  uom: string,
  startDateIso: string,
  endDateIso: string,
): DryRentalCalcResult {
  const safeRate = Math.max(0, Number(unitRate) || 0);
  const start = parseIsoUtc(startDateIso);
  const end = parseIsoUtc(endDateIso);

  if (!start || !end || end < start) {
    return {
      amount: 0,
      totalDays: 0,
      quantity: 0,
      unitLabel: uom || 'Month',
      basisSummary: 'Periode tidak valid',
      isFullCycle: false,
    };
  }

  const totalDays = Math.round((end.getTime() - start.getTime()) / MS_PER_DAY) + 1;
  const normalizedUom = (uom || 'MONTHLY').toUpperCase();

  if (normalizedUom === 'DAILY') {
    return {
      amount: Math.round(safeRate * totalDays),
      totalDays,
      quantity: totalDays,
      unitLabel: 'Days',
      basisSummary: `${totalDays} hari × tarif harian`,
      isFullCycle: true,
    };
  }

  if (normalizedUom === 'WEEKLY') {
    const weeks = totalDays / 7;
    return {
      amount: Math.round(safeRate * weeks),
      totalDays,
      quantity: Number(weeks.toFixed(2)),
      unitLabel: 'Weeks',
      basisSummary: `${totalDays} hari (${weeks.toFixed(2)} minggu)`,
      isFullCycle: totalDays % 7 === 0,
    };
  }

  if (normalizedUom === 'LUMPSUM') {
    return {
      amount: Math.round(safeRate),
      totalDays,
      quantity: 1,
      unitLabel: 'Lumpsum',
      basisSummary: `Fixed Lumpsum (${totalDays} hari)`,
      isFullCycle: true,
    };
  }

  // Default: MONTHLY (or HOURS fallback treated as MONTHLY contract)
  const nextDay = addDaysUtc(end, 1);
  const monthDelta =
    (nextDay.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    (nextDay.getUTCMonth() - start.getUTCMonth());

  if (monthDelta >= 1) {
    const expectedNext = addMonthsClampedUtc(start, monthDelta);
    if (formatUtcIso(expectedNext) === formatUtcIso(nextDay)) {
      return {
        amount: Math.round(safeRate * monthDelta),
        totalDays,
        quantity: monthDelta,
        unitLabel: monthDelta === 1 ? 'Month' : 'Months',
        basisSummary: `${monthDelta} siklus penuh (${totalDays} hari)`,
        isFullCycle: true,
      };
    }
  }

  // Partial period: exact calendar-day prorata per calendar month
  const dayCounts = new Map<string, { year: number; month: number; days: number }>();
  for (let cur = start; cur <= end; cur = addDaysUtc(cur, 1)) {
    const y = cur.getUTCFullYear();
    const m = cur.getUTCMonth() + 1;
    const key = `${y}-${String(m).padStart(2, '0')}`;
    const existing = dayCounts.get(key);
    if (existing) {
      existing.days += 1;
    } else {
      dayCounts.set(key, { year: y, month: m, days: 1 });
    }
  }

  let monthFraction = 0;
  for (const entry of dayCounts.values()) {
    monthFraction += entry.days / daysInUtcMonth(entry.year, entry.month);
  }

  return {
    amount: Math.round(safeRate * monthFraction),
    totalDays,
    quantity: Number(monthFraction.toFixed(4)),
    unitLabel: 'Month (Prorata)',
    basisSummary: `Prorata kalender (${totalDays} hari · ${(monthFraction * 100).toFixed(1)}% bln)`,
    isFullCycle: false,
  };
}

/**
 * Subtracts a list of already-billed date ranges from [rangeStartIso, rangeEndIso] inclusive,
 * returning ordered remaining unbilled contiguous segments.
 */
export function subtractDateRanges(
  rangeStartIso: string,
  rangeEndIso: string,
  excludedRanges: Array<{ periodStart: string; periodEnd: string }>,
): Array<{ periodStart: string; periodEnd: string }> {
  const start = parseIsoUtc(rangeStartIso);
  const end = parseIsoUtc(rangeEndIso);
  if (!start || !end || end < start) return [];

  const sorted = excludedRanges
    .map((r) => ({
      s: parseIsoUtc(r.periodStart),
      e: parseIsoUtc(r.periodEnd),
    }))
    .filter((r): r is { s: Date; e: Date } => r.s !== null && r.e !== null && r.e >= r.s)
    .filter((r) => r.s <= end && r.e >= start)
    .sort((a, b) => a.s.getTime() - b.s.getTime());

  const remaining: Array<{ periodStart: string; periodEnd: string }> = [];
  let cursor = start;

  for (const ex of sorted) {
    if (ex.s > cursor) {
      const gapEnd = addDaysUtc(ex.s, -1);
      if (gapEnd >= cursor) {
        remaining.push({
          periodStart: formatUtcIso(cursor),
          periodEnd: formatUtcIso(gapEnd > end ? end : gapEnd),
        });
      }
    }
    const nextAfterEx = addDaysUtc(ex.e, 1);
    if (nextAfterEx > cursor) {
      cursor = nextAfterEx;
    }
    if (cursor > end) break;
  }

  if (cursor <= end) {
    remaining.push({
      periodStart: formatUtcIso(cursor),
      periodEnd: formatUtcIso(end),
    });
  }

  return remaining;
}

/**
 * Suggests the next unbilled 1-month DRY billing cycle for a Delivery Order.
 */
export function suggestNextUnbilledDryPeriod(
  contractStartIso: string | null | undefined,
  contractEndIso: string | null | undefined,
  billedRanges: Array<{ periodStart: string; periodEnd: string }>,
): { periodStart: string; periodEnd: string } {
  const todayIso = new Date().toISOString().slice(0, 10);
  const baseStart = parseIsoUtc(contractStartIso || todayIso) ?? parseIsoUtc(todayIso)!;
  const baseEnd = contractEndIso ? parseIsoUtc(contractEndIso) : null;

  const sortedBilled = [...billedRanges]
    .map((r) => ({
      s: parseIsoUtc(r.periodStart),
      e: parseIsoUtc(r.periodEnd),
    }))
    .filter((r): r is { s: Date; e: Date } => r.s !== null && r.e !== null && r.e >= r.s)
    .sort((a, b) => a.s.getTime() - b.s.getTime());

  let nextStart = baseStart;
  if (baseEnd && baseEnd >= baseStart) {
    const unbilledGaps = subtractDateRanges(
      formatUtcIso(baseStart),
      formatUtcIso(baseEnd),
      billedRanges,
    );
    if (unbilledGaps.length > 0) {
      nextStart = parseIsoUtc(unbilledGaps[0].periodStart)!;
    } else if (sortedBilled.length > 0) {
      const latestEnd = sortedBilled.reduce(
        (max, r) => (r.e > max ? r.e : max),
        sortedBilled[0].e,
      );
      nextStart = addDaysUtc(latestEnd, 1);
    }
  } else if (sortedBilled.length > 0) {
    const latestEnd = sortedBilled.reduce(
      (max, r) => (r.e > max ? r.e : max),
      sortedBilled[0].e,
    );
    nextStart = addDaysUtc(latestEnd, 1);
  }

  let candidateEnd = addDaysUtc(addMonthsClampedUtc(nextStart, 1), -1);

  // If contractEnd falls inside this 1-month cycle, snap to contractEnd
  if (baseEnd && baseEnd >= nextStart && baseEnd < candidateEnd) {
    candidateEnd = baseEnd;
  }

  // Ensure candidateEnd does not collide with any future billed range
  const nextBilledAfterStart = sortedBilled.find((r) => r.s > nextStart);
  if (nextBilledAfterStart && candidateEnd >= nextBilledAfterStart.s) {
    candidateEnd = addDaysUtc(nextBilledAfterStart.s, -1);
  }

  if (candidateEnd < nextStart) {
    candidateEnd = nextStart;
  }

  return {
    periodStart: formatUtcIso(nextStart),
    periodEnd: formatUtcIso(candidateEnd),
  };
}

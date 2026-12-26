export const DETAIL_REVENUE_BILLING_FILTERS = [
  'ALL',
  'UNBILLED',
  'INVOICED',
] as const;
export type DetailRevenueBillingStatusFilter =
  (typeof DETAIL_REVENUE_BILLING_FILTERS)[number];

export type DetailRevenueRowType = 'DO' | 'CHARGE' | 'TS' | 'DRY';

export type DetailRevenueDueStatus = 'due' | 'not due' | 'billed';

export interface DetailRevenueMonthColumn {
  key: string; // YYYY-MM
  year: number;
  month: number; // 1-12
  label: string; // e.g. "Apr 25"
  shortLabel: string; // e.g. "Apr"
}

export interface DetailRevenueQueryParams {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  customerId?: string;
  billingStatus?: DetailRevenueBillingStatusFilter;
}

export interface DetailRevenueRowDto {
  rowId: string;
  customerNo: number;
  customerId: string;
  customerName: string;
  tranType: DetailRevenueRowType;
  tranNumber: string;
  salesPic: string;
  projectName: string;
  quotationNo: string;
  poClientNo: string;
  eqType: string;
  eqCode: string;
  periodStart: string;
  periodEnd: string;
  mobAmount: number;
  demobAmount: number;
  rentalEqQty: number;
  rentalEqPrice: number;
  rentalEqAmount: number;
  rentalOpQty: number;
  rentalOpPrice: number;
  rentalOpAmount: number;
  rentalTotal: number;
  otEqQty: number;
  otEqPrice: number;
  otEqAmount: number;
  otOpQty: number;
  otOpPrice: number;
  otOpAmount: number;
  otTotal: number;
  nonDoubleRental: number;
  doubleRental: number;
  serviceAmount: number;
  otherAmount: number;
  totalAmount: number;
  invoiceNo: string;
  invoiceDate: string;
  amountInvoice: number;
  unbilledReceivable: number;
  dueStatus: DetailRevenueDueStatus;
  tsAgingDays: number;
  lastPeriodAmount: number;
  monthlyRevenue: Record<string, number>;
  unearnedIncomeAmount: number;
}

export interface DetailRevenueSummaryDto {
  totalRows: number;
  totalCustomers: number;
  mobAmount: number;
  demobAmount: number;
  rentalEqAmount: number;
  rentalOpAmount: number;
  rentalTotal: number;
  otEqAmount: number;
  otOpAmount: number;
  otTotal: number;
  nonDoubleRental: number;
  doubleRental: number;
  serviceAmount: number;
  otherAmount: number;
  totalAmount: number;
  amountInvoice: number;
  unbilledReceivable: number;
  lastPeriodAmount: number;
  monthlyRevenue: Record<string, number>;
  unearnedIncomeAmount: number;
}

export interface DetailRevenueReportDto {
  filterStart: string;
  filterEnd: string;
  cutoffDate: string;
  customerId: string | null;
  billingStatus: DetailRevenueBillingStatusFilter;
  generatedAt: string;
  monthColumns: DetailRevenueMonthColumn[];
  rows: DetailRevenueRowDto[];
  summary: DetailRevenueSummaryDto;
}

const REPORT_MONTH_SHORT = [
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

/**
 * Generates ordered YYYY-MM columns covering [startIso, endIso] inclusive.
 * Caps at 36 months defensively to keep tables and Excel exports performant.
 */
export function buildMonthColumnsForRange(
  startIso: string,
  endIso: string,
): DetailRevenueMonthColumn[] {
  const start = new Date(`${startIso.slice(0, 10)}T00:00:00.000Z`);
  const end = new Date(`${endIso.slice(0, 10)}T00:00:00.000Z`);
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    end < start
  ) {
    return [];
  }

  const columns: DetailRevenueMonthColumn[] = [];
  let y = start.getUTCFullYear();
  let m = start.getUTCMonth() + 1;
  const endY = end.getUTCFullYear();
  const endM = end.getUTCMonth() + 1;

  while (
    (y < endY || (y === endY && m <= endM)) &&
    columns.length < 36
  ) {
    const shortName = REPORT_MONTH_SHORT[m - 1] ?? 'Jan';
    const yy = String(y).slice(-2);
    columns.push({
      key: `${y}-${String(m).padStart(2, '0')}`,
      year: y,
      month: m,
      label: `${shortName} ${yy}`,
      shortLabel: shortName,
    });

    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }

  return columns;
}

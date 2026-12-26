import type { DocumentApprovalStateDto } from './approval.types';
import {
  calculateCombinedHourlyRates,
  type ChargeRule,
  type SplitHourlyRates,
} from './uom.types';

export const TIMESHEET_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'BILLED',
] as const;
export type TimesheetStatus = (typeof TIMESHEET_STATUSES)[number];

export interface TimesheetDailyLineDto {
  id: string;
  workDate: string;
  dayName: string;
  isSunday: boolean;
  dailySlipRef: string;
  morningHours: number;
  afternoonHours: number;
  eveningHours: number;
  overtimeHours: number;
  totalNormalHours: number;
  totalOvertimeHours: number;
  totalHours: number;
  amountNormal: number;
  amountOvertime: number;
}

export interface TimesheetDailyLineInput {
  workDate: string;
  dailySlipRef?: string;
  morningHours: number;
  afternoonHours: number;
  eveningHours: number;
  overtimeHours: number;
}

export interface TimesheetHeaderDto {
  id: string;
  tsNo: string;
  deliveryOrderId: string;
  deliveryOrderNo: string;
  salesOrderId: string;
  salesOrderNo: string;
  customerName: string;
  projectName: string;
  projectLocation: string;
  salesPicId: string | null;
  salesPicName: string;
  salesPicEmail: string;
  rentalScheme: 'WET' | 'DRY';
  equipmentId: string;
  equipmentCode: string;
  equipmentModel: string;
  orderedEquipment: string;
  sequenceNo: number;
  startDate: string;
  endDate: string;
  operatorName: string;
  employeeTitle: string;
  timesheetRef: string;
  mobDemobChecked: boolean;
  collectedDailyCount: number;
  inputtedDailyCount: number;
  poSubmitted: boolean;
  status: TimesheetStatus;
  chargeRule: ChargeRule;
  rateMultiplier: number;
  workHoursMorning: number;
  workHoursAfternoon: number;
  workHoursEvening: number;
  minWorkingHours: number;
  equipmentRate: number;
  equipmentOtRate: number;
  operatorRate: number;
  operatorOtRate: number;
  totalMorning: number;
  totalAfternoon: number;
  totalEvening: number;
  totalNormalHours: number;
  totalOvertimeHours: number;
  totalHours: number;
  billableNormalHours: number;
  amountNormal: number;
  amountOvertime: number;
  amountTotal: number;
  equipmentRevenueAmount: number;
  operatorRevenueAmount: number;
  notes: string;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  lines: TimesheetDailyLineDto[];
  approvalState?: DocumentApprovalStateDto;
}

export interface GenerateTimesheetPayload {
  deliveryOrderId: string;
  startDate: string;
  endDate: string;
  autoFillWeekdays?: boolean;
  operatorName?: string;
  employeeTitle?: string;
  timesheetRef?: string;
}

export interface UpdateTimesheetPayload {
  operatorName?: string;
  employeeTitle?: string;
  timesheetRef?: string;
  mobDemobChecked?: boolean;
  collectedDailyCount?: number;
  poSubmitted?: boolean;
  notes?: string;
  lines?: TimesheetDailyLineInput[];
}

export interface ExtendTimesheetPayload {
  newEndDate: string;
  autoFillWeekdays?: boolean;
}

export interface ComputedDailyLineResult {
  totalNormalHours: number;
  totalOvertimeHours: number;
  totalHours: number;
  amountNormal: number;
  amountOvertime: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Formats decimal hours to HH:MM (e.g. 4 -> "04:00", 4.5 -> "04:30", 136 -> "136:00").
 */
export function formatDecimalHoursToHm(hours: number): string {
  const safe = Math.max(0, Number(hours) || 0);
  const totalMinutes = Math.round(safe * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Deterministic daily row formula (exact match to TS00008 + Min-Working-Hours spillover):
 * - Sunday: ALL hours (morning + afternoon + evening + overtime) go strictly into Total Overtime; Total Normal = 0.
 * - Mon–Sat: rawNormal = morning + afternoon + evening.
 *   If minWorkingHours > 0 and rawNormal > minWorkingHours, excess spills over into Total Overtime.
 */
export function calculateDailyTimesheetLine(params: {
  isSunday: boolean;
  morningHours: number;
  afternoonHours: number;
  eveningHours: number;
  overtimeHours: number;
  minWorkingHours: number;
  rates: SplitHourlyRates;
  rentalScheme: 'WET' | 'DRY';
}): ComputedDailyLineResult {
  const m = Math.max(0, Number(params.morningHours) || 0);
  const a = Math.max(0, Number(params.afternoonHours) || 0);
  const e = Math.max(0, Number(params.eveningHours) || 0);
  const ot = Math.max(0, Number(params.overtimeHours) || 0);
  const cap = Math.max(0, Number(params.minWorkingHours) || 0);
  const combined = calculateCombinedHourlyRates(
    params.rates,
    params.rentalScheme,
  );

  let totalNormalHours = 0;
  let totalOvertimeHours = 0;

  if (params.isSunday) {
    totalNormalHours = 0;
    totalOvertimeHours = round2(m + a + e + ot);
  } else {
    const rawNormal = round2(m + a + e);
    if (cap > 0 && rawNormal > cap) {
      totalNormalHours = round2(cap);
      totalOvertimeHours = round2(ot + (rawNormal - cap));
    } else {
      totalNormalHours = rawNormal;
      totalOvertimeHours = round2(ot);
    }
  }

  const totalHours = round2(totalNormalHours + totalOvertimeHours);
  const amountNormal = Math.round(totalNormalHours * combined.normalHourlyRate);
  const amountOvertime = Math.round(
    totalOvertimeHours * combined.overtimeHourlyRate,
  );

  return {
    totalNormalHours,
    totalOvertimeHours,
    totalHours,
    amountNormal,
    amountOvertime,
  };
}

export interface ComputedTimesheetSummary {
  totalMorning: number;
  totalAfternoon: number;
  totalEvening: number;
  totalNormalHours: number;
  totalOvertimeHours: number;
  totalHours: number;
  billableNormalHours: number;
  amountNormal: number;
  amountOvertime: number;
  amountTotal: number;
  equipmentRevenueAmount: number;
  operatorRevenueAmount: number;
  inputtedDailyCount: number;
}

/**
 * Deterministic Timesheet Header Summary Formula (Formula 1 Standard Heavy Equipment):
 * - ACTUAL_HOURS: Billable Normal = Total Normal; Amount Normal = Total Normal × CombinedNormalRate; Amount OT = Total OT × CombinedOtRate.
 * - MIN_CHARGE_GUARANTEE: Billable Normal = MAX(Total Normal, Multiplier); OT remains separate (Total OT × CombinedOtRate).
 * - Accounting Split: Equipment Revenue (CoA 4101) + Operator Revenue (CoA 4104) === Amount Total.
 */
export function calculateTimesheetSummary(params: {
  lines: Array<{
    morningHours: number;
    afternoonHours: number;
    eveningHours: number;
    totalNormalHours: number;
    totalOvertimeHours: number;
    totalHours: number;
  }>;
  chargeRule: ChargeRule;
  rateMultiplier: number;
  rates: SplitHourlyRates;
  rentalScheme: 'WET' | 'DRY';
}): ComputedTimesheetSummary {
  let totalMorning = 0;
  let totalAfternoon = 0;
  let totalEvening = 0;
  let totalNormalHours = 0;
  let totalOvertimeHours = 0;
  let inputtedDailyCount = 0;

  for (const line of params.lines) {
    totalMorning += Math.max(0, Number(line.morningHours) || 0);
    totalAfternoon += Math.max(0, Number(line.afternoonHours) || 0);
    totalEvening += Math.max(0, Number(line.eveningHours) || 0);
    totalNormalHours += Math.max(0, Number(line.totalNormalHours) || 0);
    totalOvertimeHours += Math.max(0, Number(line.totalOvertimeHours) || 0);
    if ((Number(line.totalHours) || 0) > 0) {
      inputtedDailyCount += 1;
    }
  }

  totalMorning = round2(totalMorning);
  totalAfternoon = round2(totalAfternoon);
  totalEvening = round2(totalEvening);
  totalNormalHours = round2(totalNormalHours);
  totalOvertimeHours = round2(totalOvertimeHours);
  const totalHours = round2(totalNormalHours + totalOvertimeHours);

  const safeMin = Math.max(0, Number(params.rateMultiplier) || 0);
  const billableNormalHours =
    params.chargeRule === 'MIN_CHARGE_GUARANTEE'
      ? round2(Math.max(totalNormalHours, safeMin))
      : totalNormalHours;

  const eqNormalRate = Math.max(0, Number(params.rates.equipmentRate) || 0);
  const eqOtRate = Math.max(0, Number(params.rates.equipmentOtRate) || 0);
  const opNormalRate =
    params.rentalScheme === 'DRY'
      ? 0
      : Math.max(0, Number(params.rates.operatorRate) || 0);
  const opOtRate =
    params.rentalScheme === 'DRY'
      ? 0
      : Math.max(0, Number(params.rates.operatorOtRate) || 0);

  const equipmentNormalAmt = Math.round(billableNormalHours * eqNormalRate);
  const operatorNormalAmt = Math.round(billableNormalHours * opNormalRate);
  const equipmentOtAmt = Math.round(totalOvertimeHours * eqOtRate);
  const operatorOtAmt = Math.round(totalOvertimeHours * opOtRate);

  const amountNormal = equipmentNormalAmt + operatorNormalAmt;
  const amountOvertime = equipmentOtAmt + operatorOtAmt;
  const amountTotal = amountNormal + amountOvertime;
  const equipmentRevenueAmount = equipmentNormalAmt + equipmentOtAmt;
  const operatorRevenueAmount = operatorNormalAmt + operatorOtAmt;

  return {
    totalMorning,
    totalAfternoon,
    totalEvening,
    totalNormalHours,
    totalOvertimeHours,
    totalHours,
    billableNormalHours,
    amountNormal,
    amountOvertime,
    amountTotal,
    equipmentRevenueAmount,
    operatorRevenueAmount,
    inputtedDailyCount,
  };
}

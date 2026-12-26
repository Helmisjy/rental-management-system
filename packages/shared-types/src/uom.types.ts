export const UOM_BILLING_BASES = [
  'HOURLY_TIMESHEET',
  'MONTHLY_MIN_HOURS',
  'FIXED_MONTHLY',
  'LUMPSUM',
] as const;
export type UomBillingBasis = (typeof UOM_BILLING_BASES)[number];

export const CHARGE_RULES = [
  'ACTUAL_HOURS',
  'MIN_CHARGE_GUARANTEE',
  'FIXED',
] as const;
export type ChargeRule = (typeof CHARGE_RULES)[number];

export interface UomDto {
  id: string;
  code: string;
  name: string;
  billingBasis: UomBillingBasis;
  hoursMultiplier: number;
  requiresTimesheet: boolean;
  defaultChargeRule: ChargeRule;
  description: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUomPayload {
  code: string;
  name: string;
  billingBasis: UomBillingBasis;
  hoursMultiplier: number;
  requiresTimesheet: boolean;
  defaultChargeRule: ChargeRule;
  description?: string;
  isActive?: boolean;
}

export interface UpdateUomPayload {
  code?: string;
  name?: string;
  billingBasis?: UomBillingBasis;
  hoursMultiplier?: number;
  requiresTimesheet?: boolean;
  defaultChargeRule?: ChargeRule;
  description?: string;
  isActive?: boolean;
}

export interface SplitHourlyRates {
  equipmentRate: number;
  equipmentOtRate: number;
  operatorRate: number;
  operatorOtRate: number;
}

export interface CombinedHourlyRates {
  normalHourlyRate: number;
  overtimeHourlyRate: number;
}

/**
 * Computes combined Normal & Overtime hourly rates from 4 split rates.
 * For DRY rentals, operator rates are always forced to 0.
 */
export function calculateCombinedHourlyRates(
  rates: SplitHourlyRates,
  rentalScheme: 'WET' | 'DRY' = 'WET',
): CombinedHourlyRates {
  const eqNormal = Math.max(0, Number(rates.equipmentRate) || 0);
  const eqOt = Math.max(0, Number(rates.equipmentOtRate) || 0);
  const opNormal =
    rentalScheme === 'DRY' ? 0 : Math.max(0, Number(rates.operatorRate) || 0);
  const opOt =
    rentalScheme === 'DRY' ? 0 : Math.max(0, Number(rates.operatorOtRate) || 0);

  return {
    normalHourlyRate: eqNormal + opNormal,
    overtimeHourlyRate: eqOt + opOt,
  };
}

/**
 * Derives an hourly rate from a contract/monthly price and UoM multiplier (e.g. 87,000,000 / 200 = 435,000/hr).
 */
export function deriveHourlyRateFromContract(
  contractPrice: number,
  hoursMultiplier: number,
): number {
  const safePrice = Math.max(0, Number(contractPrice) || 0);
  const safeMult = Math.max(1, Number(hoursMultiplier) || 1);
  return Math.round(safePrice / safeMult);
}

export interface RentalBillingCalculationResult {
  billableNormalHours: number;
  billableOvertimeHours: number;
  normalAmount: number;
  overtimeAmount: number;
  totalAmount: number;
}

/**
 * Deterministic rental billing formula shared across SO preview, Timesheet, and Billing:
 * - ACTUAL_HOURS: Normal × NormalRate + OT × OtRate
 * - MIN_CHARGE_GUARANTEE: MAX(Normal, Multiplier) × NormalRate + OT × OtRate
 * - FIXED: Qty × ContractPrice (no timesheet hours)
 */
export function calculateRentalBillingAmount(params: {
  chargeRule: ChargeRule;
  hoursMultiplier: number;
  actualNormalHours: number;
  actualOvertimeHours: number;
  rates: SplitHourlyRates;
  rentalScheme: 'WET' | 'DRY';
  fixedContractAmount?: number;
}): RentalBillingCalculationResult {
  if (params.chargeRule === 'FIXED') {
    const fixed = Math.round(Math.max(0, Number(params.fixedContractAmount) || 0));
    return {
      billableNormalHours: 0,
      billableOvertimeHours: 0,
      normalAmount: fixed,
      overtimeAmount: 0,
      totalAmount: fixed,
    };
  }

  const combined = calculateCombinedHourlyRates(
    params.rates,
    params.rentalScheme,
  );
  const safeNormal = Math.max(0, Number(params.actualNormalHours) || 0);
  const safeOt = Math.max(0, Number(params.actualOvertimeHours) || 0);
  const safeMin = Math.max(0, Number(params.hoursMultiplier) || 0);

  const billableNormalHours =
    params.chargeRule === 'MIN_CHARGE_GUARANTEE'
      ? Math.max(safeNormal, safeMin)
      : safeNormal;
  const billableOvertimeHours = safeOt;

  const normalAmount = Math.round(
    billableNormalHours * combined.normalHourlyRate,
  );
  const overtimeAmount = Math.round(
    billableOvertimeHours * combined.overtimeHourlyRate,
  );

  return {
    billableNormalHours,
    billableOvertimeHours,
    normalAmount,
    overtimeAmount,
    totalAmount: normalAmount + overtimeAmount,
  };
}

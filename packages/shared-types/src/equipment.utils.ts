import type { RoiDecisionSignal } from './equipment.types';

export interface EquipmentFinancialSummary {
  netProfit: number;
  roiPercentage: number;
  decisionSignal: RoiDecisionSignal;
}

/**
 * Computes net profit, ROI percentage, and executive decision signal
 * consistently across API and Web UI.
 */
export function calculateEquipmentFinancials(
  lifetimeRevenue: number,
  acquisitionCost: number,
  repairSpend: number,
): EquipmentFinancialSummary {
  const netProfit = lifetimeRevenue - acquisitionCost - repairSpend;
  const roiPercentage =
    acquisitionCost > 0 ? Math.round((netProfit / acquisitionCost) * 100) : 0;

  let decisionSignal: RoiDecisionSignal = 'REVIEW / DISPOSE';
  if (roiPercentage >= 35) {
    decisionSignal = 'BUY MORE';
  } else if (roiPercentage >= 0) {
    decisionSignal = 'KEEP';
  }

  return {
    netProfit,
    roiPercentage,
    decisionSignal,
  };
}

/**
 * Computes days remaining until SIA/SILO expiry date relative to real today (UTC date).
 */
export function getDaysUntilSiaExpiry(
  siaExpiryIso: string,
  referenceDate: Date = new Date(),
): number {
  const expiryDate = new Date(`${siaExpiryIso.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(expiryDate.getTime())) {
    return -1;
  }
  const refUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate(),
  );
  return Math.ceil((expiryDate.getTime() - refUtc) / (1000 * 60 * 60 * 24));
}

/**
 * Evaluates whether an SIA/SILO certificate is compliant (more than 30 days until expiry).
 */
export function isSiaCertificateCompliant(
  siaExpiryIso: string,
  referenceDate: Date = new Date(),
): boolean {
  const daysRemaining = getDaysUntilSiaExpiry(siaExpiryIso, referenceDate);
  return daysRemaining > 30;
}

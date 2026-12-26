export const BILLING_UOMS = ['HOURS', 'MONTHLY', 'LUMPSUM'] as const;
export type BillingUom = (typeof BILLING_UOMS)[number];

export interface ReferenceRateDto {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryPhotoUrl: string;
  uom: BillingUom;
  standardHoursPerMonth: number;
  baseRate: number;
  overtimeRate: number;
  standbyRate: number;
  mobDemobFee: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateReferenceRatePayload {
  categoryId: string;
  uom: BillingUom;
  standardHoursPerMonth?: number;
  baseRate: number;
  overtimeRate?: number;
  standbyRate?: number;
  mobDemobFee?: number;
  notes?: string;
}

export interface UpdateReferenceRatePayload {
  categoryId?: string;
  uom?: BillingUom;
  standardHoursPerMonth?: number;
  baseRate?: number;
  overtimeRate?: number;
  standbyRate?: number;
  mobDemobFee?: number;
  notes?: string;
}

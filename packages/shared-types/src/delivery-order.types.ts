import type { DocumentApprovalStateDto } from './approval.types';

export const DELIVERY_ORDER_STATUSES = [
  'DRAFT',
  'DELIVERED',
  'RETURNED',
  'CANCELLED',
] as const;
export type DeliveryOrderStatus = (typeof DELIVERY_ORDER_STATUSES)[number];

export const RETURN_CONDITIONS = ['GOOD', 'NEEDS_REPAIR'] as const;
export type ReturnCondition = (typeof RETURN_CONDITIONS)[number];

export const MOB_DEMOB_BILLING_STATUSES = [
  'NONE',
  'MOB_RECOGNIZED',
  'FULLY_RECOGNIZED',
] as const;
export type MobDemobBillingStatus = (typeof MOB_DEMOB_BILLING_STATUSES)[number];

export interface DeliveryOrderDto {
  id: string;
  doNo: string;
  salesOrderId: string;
  salesOrderNo: string;
  customerName: string;
  projectName: string;
  salesPicId: string | null;
  salesPicName: string;
  salesPicEmail: string;
  rentalScheme: 'WET' | 'DRY';
  equipmentId: string;
  equipmentCode: string;
  equipmentModel: string;
  equipmentSiaExpiry: string;
  sequenceNo: number;
  orderedEquipment: string;
  sourceLocation: string;
  siteLocation: string;
  deliveryLocation: string;
  status: DeliveryOrderStatus;
  deliveryDate: string | null;
  startDate: string | null;
  endDate: string | null;
  riggerCount: number;
  helperCount: number;
  steelPlateCount: number;
  hmStart: number;
  bastOutNo: string;
  driverName: string;
  operatorName: string;
  returnDate: string | null;
  hmEnd: number | null;
  bastInNo: string;
  returnCondition: ReturnCondition | null;
  returnNotes: string;
  mobDemobContractAmount: number;
  chargeMobOnDelivery: boolean;
  mobSplitPct: number;
  chargeDemobOnReturn: boolean;
  demobSplitPct: number;
  recognizedMobAmount: number;
  recognizedDemobAmount: number;
  totalRecognizedMobDemob: number;
  mobDemobBillingStatus: MobDemobBillingStatus;
  incomeAccountCode: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  approvalState?: DocumentApprovalStateDto;
}

export interface CreateDeliveryOrderPayload {
  salesOrderId: string;
  equipmentId: string;
  sequenceNo: number;
  orderedEquipment?: string;
  sourceLocation?: string;
  siteLocation?: string;
  deliveryDate?: string;
  startDate?: string;
  endDate?: string;
  riggerCount?: number;
  helperCount?: number;
  steelPlateCount?: number;
  driverName?: string;
  operatorName?: string;
  chargeMobOnDelivery?: boolean;
  mobSplitPct?: number;
  chargeDemobOnReturn?: boolean;
  demobSplitPct?: number;
}

export interface DeliverOrderPayload {
  deliveryDate: string;
  startDate?: string;
  endDate?: string;
  sourceLocation?: string;
  siteLocation?: string;
  riggerCount?: number;
  helperCount?: number;
  steelPlateCount?: number;
  hmStart: number;
  bastOutNo: string;
  driverName?: string;
  operatorName?: string;
  chargeMobOnDelivery: boolean;
  mobSplitPct: number;
  chargeDemobOnReturn: boolean;
  demobSplitPct: number;
}

export interface ReturnOrderPayload {
  returnDate: string;
  hmEnd: number;
  bastInNo: string;
  returnCondition: ReturnCondition;
  returnNotes?: string;
  chargeDemobOnReturn: boolean;
  demobSplitPct: number;
}

export function calculateMobDemobSplitAmount(
  contractAmount: number,
  enabled: boolean,
  splitPct: number,
): number {
  if (!enabled) return 0;
  const safeContract = Math.max(0, Number(contractAmount) || 0);
  const safePct = Math.min(100, Math.max(0, Number(splitPct) || 0));
  return Math.round((safeContract * safePct) / 100);
}

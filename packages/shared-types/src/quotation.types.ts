import type { DocumentApprovalStateDto } from './approval.types';
import type { BillingUom } from './reference-rate.types';
import type { ChargeRule } from './uom.types';

export const RENTAL_SCHEMES = ['WET', 'DRY'] as const;
export type RentalScheme = (typeof RENTAL_SCHEMES)[number];

export const QUOTATION_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'CONVERTED_TO_SO',
] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export type ResponsibilityOwner = 'OWNER' | 'CUSTOMER' | 'SHARED';

export interface QuotationEquipmentPeriodDto {
  sequence: number;
  categoryId: string;
  equipmentType: string;
  equipmentId?: string;
  equipmentCode?: string;
  capacity: string;
  startDate: string;
  endDate: string;
  rigger: number;
  helper: number;
  steelPlate: number;
  status: string;
  conflictNote?: string;
}

export interface QuotationResponsibilityDto {
  item: string;
  borneBy: ResponsibilityOwner;
  notes: string;
}

export const DEFAULT_QUOTATION_RESPONSIBILITIES: QuotationResponsibilityDto[] = [
  { item: 'Mobilization', borneBy: 'OWNER', notes: 'Pengiriman unit dari yard ke lokasi proyek' },
  { item: 'Demobilization', borneBy: 'OWNER', notes: 'Penarikan unit kembali ke yard setelah selesai' },
  { item: 'Assembly', borneBy: 'OWNER', notes: 'Pemasangan & rigging awal unit di site' },
  { item: 'Disassembly', borneBy: 'OWNER', notes: 'Pembongkaran unit sebelum demobilisasi' },
  { item: 'Loading', borneBy: 'OWNER', notes: 'Pemuatan unit saat mobilisasi' },
  { item: 'Unloading', borneBy: 'OWNER', notes: 'Penurunan unit di lokasi proyek' },
  { item: 'Assist Crane (Assembly/Disassembly & Loading/Unloading)', borneBy: 'CUSTOMER', notes: 'Alat bantu bongkar pasang di site' },
  { item: 'Lifting Gear', borneBy: 'CUSTOMER', notes: 'Sling, shackle, dan perlengkapan angkat khusus' },
  { item: 'Accommodation (incl. Laundry)', borneBy: 'CUSTOMER', notes: 'Mess & akomodasi operator di sekitar site' },
  { item: 'Operator Meal', borneBy: 'OWNER', notes: 'Uang makan operator selama bertugas' },
  { item: 'Local Transportation', borneBy: 'CUSTOMER', notes: 'Transportasi harian operator dari mess ke site' },
  { item: 'Fuel / BBM', borneBy: 'CUSTOMER', notes: 'Solar industri sesuai spesifikasi unit' },
];

export const CHARGE_TYPES = [
  'MANPOWER',
  'MESS_OPERATOR',
  'STEEL_PLATE',
  'MOB_DEMOB',
  'OTHER',
] as const;
export type ChargeType = (typeof CHARGE_TYPES)[number];

export interface QuotationChargeDto {
  id: string;
  chargeType: ChargeType;
  description: string;
  quantity: number;
  unitLabel: string;
  unitRate: number;
  lineSubtotal: number;
}

export interface QuotationChargeInput {
  chargeType: ChargeType;
  description: string;
  quantity: number;
  unitLabel?: string;
  unitRate: number;
}

export interface QuotationItemDto {
  id: string;
  sequenceNo: number;
  productId: string | null;
  productCode: string | null;
  productName: string | null;
  productRole: string | null;
  productLabel: string;
  incomeAccountCode: string | null;
  categoryId: string;
  categoryName: string;
  categoryPhotoUrl: string;
  equipmentId: string | null;
  equipmentCode: string | null;
  equipmentModel: string | null;
  uom: BillingUom;
  requiresTimesheet: boolean;
  quantity: number;
  duration: number;
  refHoursPerMonth: number;
  unitRate: number;
  overtimeRate: number;
  mobDemobFee: number;
  lineSubtotal: number;
}

export interface QuotationDto {
  id: string;
  quotationNo: string;
  customerId: string;
  customerCode: string;
  customerName: string;
  customerNpwp: string;
  customerAddress: string;
  salesPicId: string | null;
  salesPicName: string;
  salesPicEmail: string;
  picName: string;
  projectName: string;
  siteLocation: string;
  salesOrderRef: string;
  pricelistLabel: string;
  quotationDate: string;
  validUntil: string;
  paymentTerm: string;
  workingType: string;
  budgetHours: number;
  budgetAmount: number;
  rentalScheme: RentalScheme;
  status: QuotationStatus;
  subtotal: number;
  discountAmount: number;
  dppAmount: number;
  ppnRate: number;
  ppnAmount: number;
  grandTotal: number;
  notes: string;
  equipmentPeriods: QuotationEquipmentPeriodDto[];
  responsibilities: QuotationResponsibilityDto[];
  uomId: string | null;
  uomCode: string | null;
  uomName: string | null;
  rateMultiplier: number;
  chargeRule: ChargeRule;
  workHoursMorning: number;
  workHoursAfternoon: number;
  workHoursEvening: number;
  minWorkingHours: number;
  startWorkingTime: string;
  endWorkingTime: string;
  equipmentRate: number;
  equipmentOtRate: number;
  operatorRate: number;
  operatorOtRate: number;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: QuotationItemDto[];
  charges: QuotationChargeDto[];
  approvalState?: DocumentApprovalStateDto;
}

export interface QuotationItemInput {
  sequenceNo?: number;
  productId?: string | null;
  productLabel?: string;
  categoryId: string;
  equipmentId?: string | null;
  uom: BillingUom;
  requiresTimesheet?: boolean;
  quantity: number;
  duration: number;
  refHoursPerMonth?: number;
  unitRate: number;
  overtimeRate?: number;
  mobDemobFee?: number;
}

export interface CreateQuotationPayload {
  customerId: string;
  picName?: string;
  projectName: string;
  siteLocation: string;
  salesOrderRef?: string;
  pricelistLabel?: string;
  quotationDate?: string;
  validUntil: string;
  paymentTerm?: string;
  workingType?: string;
  budgetHours?: number;
  budgetAmount?: number;
  rentalScheme: RentalScheme;
  discountAmount?: number;
  ppnRate?: number;
  notes?: string;
  equipmentPeriods?: QuotationEquipmentPeriodDto[];
  responsibilities?: QuotationResponsibilityDto[];
  uomId?: string | null;
  rateMultiplier?: number;
  chargeRule?: ChargeRule;
  workHoursMorning?: number;
  workHoursAfternoon?: number;
  workHoursEvening?: number;
  minWorkingHours?: number;
  startWorkingTime?: string;
  endWorkingTime?: string;
  equipmentRate?: number;
  equipmentOtRate?: number;
  operatorRate?: number;
  operatorOtRate?: number;
  items: QuotationItemInput[];
  charges?: QuotationChargeInput[];
}

export interface UpdateQuotationPayload {
  customerId?: string;
  picName?: string;
  projectName?: string;
  siteLocation?: string;
  salesOrderRef?: string;
  pricelistLabel?: string;
  quotationDate?: string;
  validUntil?: string;
  paymentTerm?: string;
  workingType?: string;
  budgetHours?: number;
  budgetAmount?: number;
  rentalScheme?: RentalScheme;
  discountAmount?: number;
  ppnRate?: number;
  notes?: string;
  equipmentPeriods?: QuotationEquipmentPeriodDto[];
  responsibilities?: QuotationResponsibilityDto[];
  uomId?: string | null;
  rateMultiplier?: number;
  chargeRule?: ChargeRule;
  workHoursMorning?: number;
  workHoursAfternoon?: number;
  workHoursEvening?: number;
  minWorkingHours?: number;
  startWorkingTime?: string;
  endWorkingTime?: string;
  equipmentRate?: number;
  equipmentOtRate?: number;
  operatorRate?: number;
  operatorOtRate?: number;
  items?: QuotationItemInput[];
  charges?: QuotationChargeInput[];
}

export interface QuotationTotalsSummary {
  subtotal: number;
  discountAmount: number;
  dppAmount: number;
  ppnAmount: number;
  grandTotal: number;
}

/**
 * Computes line subtotal deterministically:
 * (quantity * duration * unitRate) + (quantity * mobDemobFee).
 */
export function calculateQuotationLineSubtotal(item: {
  quantity: number;
  duration: number;
  unitRate: number;
  mobDemobFee?: number;
}): number {
  const qty = Math.max(0, Number(item.quantity) || 0);
  const dur = Math.max(0, Number(item.duration) || 0);
  const rate = Math.max(0, Number(item.unitRate) || 0);
  const mob = Math.max(0, Number(item.mobDemobFee) || 0);
  return Math.round(qty * dur * rate + qty * mob);
}

export function calculateQuotationChargeSubtotal(charge: {
  quantity: number;
  unitRate: number;
}): number {
  const qty = Math.max(0, Number(charge.quantity) || 0);
  const rate = Math.max(0, Number(charge.unitRate) || 0);
  return Math.round(qty * rate);
}

/**
 * Computes Quotation Subtotal (Equipment Lines + Additional Charges), DPP, PPN, and Grand Total in IDR.
 */
export function calculateQuotationTotals(
  items: Array<{
    quantity: number;
    duration: number;
    unitRate: number;
    mobDemobFee?: number;
  }>,
  discountAmount: number = 0,
  ppnRate: number = 11,
  charges: Array<{ quantity: number; unitRate: number }> = [],
): QuotationTotalsSummary {
  const equipmentSubtotal = items.reduce(
    (sum, item) => sum + calculateQuotationLineSubtotal(item),
    0,
  );
  const chargesSubtotal = charges.reduce(
    (sum, charge) => sum + calculateQuotationChargeSubtotal(charge),
    0,
  );
  const subtotal = equipmentSubtotal + chargesSubtotal;
  const safeDiscount = Math.min(Math.max(0, discountAmount), subtotal);
  const dppAmount = Math.max(0, subtotal - safeDiscount);
  const ppnAmount = Math.round((dppAmount * Math.max(0, ppnRate)) / 100);
  const grandTotal = dppAmount + ppnAmount;

  return {
    subtotal,
    discountAmount: safeDiscount,
    dppAmount,
    ppnAmount,
    grandTotal,
  };
}

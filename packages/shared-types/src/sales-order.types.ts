import type { DocumentApprovalStateDto } from './approval.types';
import type {
  QuotationChargeDto,
  QuotationChargeInput,
  QuotationEquipmentPeriodDto,
  QuotationItemDto,
  QuotationItemInput,
  QuotationResponsibilityDto,
  RentalScheme,
} from './quotation.types';
import type { ChargeRule } from './uom.types';

export const SALES_ORDER_STATUSES = [
  'DRAFT',
  'CONFIRMED',
  'ACTIVE',
  'COMPLETED',
  'CANCELLED',
] as const;
export type SalesOrderStatus = (typeof SALES_ORDER_STATUSES)[number];

export interface SalesOrderConfirmSummaryDto {
  lockedCount: number;
  pendingAssignmentCount: number;
  conflictMessages: string[];
}

export interface SalesOrderDto {
  id: string;
  soNo: string;
  quotationId: string | null;
  customerId: string;
  customerCode: string;
  customerName: string;
  customerNpwp: string;
  customerAddress: string;
  salesPicId: string | null;
  salesPicName: string;
  salesPicEmail: string;
  picName: string;
  customerPoNo: string;
  projectName: string;
  siteLocation: string;
  pricelistLabel: string;
  orderDate: string;
  validUntil: string;
  paymentTerm: string;
  workingType: string;
  budgetHours: number;
  budgetAmount: number;
  rentalScheme: RentalScheme;
  status: SalesOrderStatus;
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
  confirmedBy: string | null;
  confirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: QuotationItemDto[];
  charges: QuotationChargeDto[];
  deliveryOrderCount: number;
  timesheetCount: number;
  invoiceCount: number;
  approvalState?: DocumentApprovalStateDto;
  confirmSummary?: SalesOrderConfirmSummaryDto;
}

export interface UpdateSalesOrderPayload {
  picName?: string;
  customerPoNo?: string;
  projectName?: string;
  siteLocation?: string;
  pricelistLabel?: string;
  orderDate?: string;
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

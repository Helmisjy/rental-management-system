export const EQUIPMENT_STATUSES = [
  'AVAILABLE',
  'ON_RENTAL',
  'UNDER_REPAIR',
] as const;

export type EquipmentStatus = (typeof EQUIPMENT_STATUSES)[number];

export const DEFAULT_EQUIPMENT_CATEGORIES = [
  'Excavator',
  'Bulldozer',
  'Mobile Crane',
  'Wheel Loader',
  'Dump Truck',
  'Vibratory Roller',
] as const;

/** Kept as alias for backwards compatibility; categories are now dynamic from DB. */
export const EQUIPMENT_CATEGORIES = DEFAULT_EQUIPMENT_CATEGORIES;
export type EquipmentCategory = string;

export type ProjectHistoryStatus = 'ACTIVE' | 'COMPLETED';
export type RepairWorkOrderStatus = 'IN_PROGRESS' | 'COMPLETED';
export type RoiDecisionSignal = 'BUY MORE' | 'KEEP' | 'REVIEW / DISPOSE';
export type DashboardPeriodKey = 'Q4' | 'YTD' | 'ALL';

export interface EquipmentCategoryDto {
  id: string;
  name: string;
  photoUrl: string;
  equipmentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEquipmentCategoryPayload {
  name: string;
  photoUrl: string;
}

export interface UpdateEquipmentCategoryPayload {
  name?: string;
  photoUrl?: string;
}

export interface EquipmentProjectDto {
  id: string;
  contractCode: string;
  customerName: string;
  siteName: string;
  periodLabel: string;
  contractValue: number;
  status: ProjectHistoryStatus;
}

export interface EquipmentRepairDto {
  id: string;
  workOrderCode: string;
  repairDate: string;
  issueDescription: string;
  cost: number;
  status: RepairWorkOrderStatus;
}

export interface EquipmentDto {
  id: string;
  code: string;
  model: string;
  capacity: string;
  categoryId: string | null;
  category: string;
  categoryPhotoUrl: string;
  serialNo: string;
  location: string;
  status: EquipmentStatus;
  hourMeter: number;
  acquisitionCost: number;
  lifetimeRevenue: number;
  repairSpend: number;
  repairBudget: number;
  siloOk: boolean;
  siaNumber: string;
  siaIssuer: string;
  siaExpiry: string;
  lockedBy: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  actualInvoicedRevenueIdr?: number;
  activeProjectSummary?: string | null;
  projects: EquipmentProjectDto[];
  repairs: EquipmentRepairDto[];
}

export interface CreateEquipmentPayload {
  code: string;
  model: string;
  capacity?: string;
  categoryId?: string;
  category?: string;
  serialNo?: string;
  location: string;
  status?: EquipmentStatus;
  hourMeter?: number;
  acquisitionCost: number;
  repairBudget?: number;
  siaNumber?: string;
  siaIssuer?: string;
  siaExpiry?: string;
}

export interface UpdateEquipmentPayload {
  code?: string;
  model?: string;
  capacity?: string;
  categoryId?: string;
  category?: string;
  serialNo?: string;
  location?: string;
  status?: EquipmentStatus;
  hourMeter?: number;
  acquisitionCost?: number;
  repairBudget?: number;
  siaNumber?: string;
  siaIssuer?: string;
  siaExpiry?: string;
  lockedBy?: string;
  version?: number;
}

export interface EquipmentFilterQuery {
  search?: string;
  category?: string;
  status?: string;
}

export interface EquipmentDocumentDto {
  id: string;
  equipmentId: string;
  docType: string;
  title: string;
  docNumber: string;
  issuer: string;
  expiryDate: string | null;
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploadedBy: string;
  createdAt: string;
}

export type EquipmentLifecycleEventType =
  | 'UNIT_CREATED'
  | 'SOFT_BOOKING'
  | 'HARD_BOOKING'
  | 'MAINTENANCE_BLOCK'
  | 'ALLOCATION_RELEASED'
  | 'DO_CREATED'
  | 'DO_DELIVERED'
  | 'DO_RETURNED';

export interface EquipmentLifecycleEventDto {
  id: string;
  eventType: EquipmentLifecycleEventType;
  badgeLabel: string;
  occurredAt: string;
  title: string;
  transitionLabel: string;
  description: string;
  referenceNo?: string;
}

export type OperationalNotificationType =
  | 'SO_AWAITING_DO'
  | 'DO_PENDING_DISPATCH'
  | 'SIA_EXPIRING';

export interface OperationalNotificationDto {
  id: string;
  type: OperationalNotificationType;
  title: string;
  description: string;
  targetId: string;
  referenceNo: string;
  severity: 'info' | 'warning' | 'danger';
}

export interface DashboardUnitRowDto {
  id: string;
  code: string;
  model: string;
  category: string;
  categoryPhotoUrl: string;
  capacity: string;
  status: EquipmentStatus;
  location: string;
  siloOk: boolean;
  siaExpiry: string;
  daysUntilSiaExpiry: number;
  activeContractLabel: string | null;
  actualInvoicedRevenueIdr: number;
}

export interface DashboardPeriodSeries {
  rev: number;
  util: number;
  repair: number;
  profit: number;
  labels: string[];
  revSeries: number[];
  repSeries: number[];
}

export interface DashboardSummaryDto {
  totalFleet: number;
  onRentalCount: number;
  availableCount: number;
  underRepairCount: number;
  validSiaCount: number;
  expiringSiaCount: number;
  actualRevenueIdr: number;
  activeContractsCount: number;
  hasRealRevenueData: boolean;
  unitOperationalRows: DashboardUnitRowDto[];
  periods: Record<DashboardPeriodKey, DashboardPeriodSeries>;
}

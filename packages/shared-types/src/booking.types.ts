export const ALLOCATION_TYPES = [
  'SOFT_BOOKING',
  'HARD_BOOKING',
  'MAINTENANCE_BLOCK',
] as const;
export type AllocationType = (typeof ALLOCATION_TYPES)[number];

export const ALLOCATION_STATUSES = [
  'ACTIVE',
  'RELEASED',
  'EXPIRED',
  'CONVERTED',
] as const;
export type AllocationStatus = (typeof ALLOCATION_STATUSES)[number];

export type AvailabilityState =
  | 'AVAILABLE'
  | 'SOFT_BOOKED'
  | 'HARD_BOOKED'
  | 'UNDER_REPAIR';

export interface EquipmentAllocationDto {
  id: string;
  equipmentId: string;
  equipmentCode: string;
  equipmentModel: string;
  equipmentCategory: string;
  equipmentCapacity: string;
  quotationId: string | null;
  referenceNo: string;
  customerName: string;
  projectName: string;
  siteLocation: string;
  marketingPic: string;
  allocationType: AllocationType;
  status: AllocationStatus;
  reservedFrom: string;
  reservedTo: string;
  expiresAt: string | null;
  releaseReason: string | null;
  releasedBy: string | null;
  createdAt: string;
}

export interface EquipmentAvailabilityOptionDto {
  equipmentId: string;
  code: string;
  model: string;
  categoryId: string | null;
  category: string;
  capacity: string;
  location: string;
  physicalStatus: string;
  siaExpiry: string;
  siloOk: boolean;
  siaExpiresDuringBooking: boolean;
  availabilityState: AvailabilityState;
  conflictingAllocations: EquipmentAllocationDto[];
}

export interface CreateAllocationPayload {
  equipmentId: string;
  quotationId?: string | null;
  referenceNo: string;
  customerName: string;
  projectName: string;
  siteLocation?: string;
  marketingPic?: string;
  allocationType: AllocationType;
  reservedFrom: string;
  reservedTo: string;
  expiresAt?: string | null;
}

export interface ReleaseAllocationPayload {
  reason?: string;
  releasedBy?: string;
}

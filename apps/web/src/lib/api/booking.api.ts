import type {
  CreateAllocationPayload,
  EquipmentAllocationDto,
  EquipmentAvailabilityOptionDto,
  ReleaseAllocationPayload,
} from '@apexfleet/shared-types';
import { requestJson } from './auth-fetch';

export function fetchAllocationList(
  equipmentId?: string,
  window?: { from?: string; to?: string },
): Promise<EquipmentAllocationDto[]> {
  const qs = new URLSearchParams();
  if (equipmentId) qs.set('equipmentId', equipmentId);
  if (window?.from) qs.set('from', window.from);
  if (window?.to) qs.set('to', window.to);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return requestJson<EquipmentAllocationDto[]>(`/allocations${query}`);
}

export function checkEquipmentAvailability(params: {
  categoryId?: string;
  capacity?: string;
  startDate: string;
  endDate: string;
}): Promise<EquipmentAvailabilityOptionDto[]> {
  const search = new URLSearchParams({
    startDate: params.startDate,
    endDate: params.endDate,
  });
  if (params.categoryId && params.categoryId !== 'ALL') {
    search.set('categoryId', params.categoryId);
  }
  if (params.capacity?.trim()) {
    search.set('capacity', params.capacity.trim());
  }
  return requestJson<EquipmentAvailabilityOptionDto[]>(
    `/allocations/check-availability?${search.toString()}`,
  );
}

export function createAllocation(
  payload: CreateAllocationPayload,
): Promise<EquipmentAllocationDto> {
  return requestJson<EquipmentAllocationDto>('/allocations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function releaseAllocation(
  id: string,
  payload: ReleaseAllocationPayload = {},
): Promise<EquipmentAllocationDto> {
  return requestJson<EquipmentAllocationDto>(`/allocations/${id}/release`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

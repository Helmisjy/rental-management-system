import type {
  CreateEquipmentPayload,
  DashboardSummaryDto,
  EquipmentDocumentDto,
  EquipmentDto,
  EquipmentFilterQuery,
  EquipmentLifecycleEventDto,
  OperationalNotificationDto,
  UpdateEquipmentPayload,
} from '@apexfleet/shared-types';
import { apiFetch, extractApiError, requestJson } from './auth-fetch';

export async function fetchEquipmentList(
  query?: EquipmentFilterQuery,
): Promise<EquipmentDto[]> {
  const params = new URLSearchParams();
  if (query?.search?.trim()) params.set('search', query.search.trim());
  if (query?.category && query.category !== 'ALL') {
    params.set('category', query.category);
  }
  if (query?.status && query.status !== 'ALL') {
    params.set('status', query.status);
  }

  const queryString = params.toString();
  return requestJson<EquipmentDto[]>(
    `/equipment${queryString ? `?${queryString}` : ''}`,
  );
}

export async function fetchEquipmentById(id: string): Promise<EquipmentDto> {
  return requestJson<EquipmentDto>(`/equipment/${id}`);
}

export async function fetchEquipmentLifecycle(
  id: string,
): Promise<EquipmentLifecycleEventDto[]> {
  return requestJson<EquipmentLifecycleEventDto[]>(`/equipment/${id}/lifecycle`);
}

export async function fetchEquipmentDocuments(
  id: string,
): Promise<EquipmentDocumentDto[]> {
  return requestJson<EquipmentDocumentDto[]>(`/equipment/${id}/documents`);
}

export interface UploadSiaDocumentParams {
  file: File;
  title?: string;
  docNumber?: string;
  issuer?: string;
  expiryDate?: string;
}

export async function uploadEquipmentSiaDocument(
  equipmentId: string,
  params: UploadSiaDocumentParams,
): Promise<{ document: EquipmentDocumentDto; equipment: EquipmentDto }> {
  const formData = new FormData();
  formData.append('file', params.file);
  if (params.title?.trim()) formData.append('title', params.title.trim());
  if (params.docNumber?.trim()) {
    formData.append('docNumber', params.docNumber.trim());
  }
  if (params.issuer?.trim()) formData.append('issuer', params.issuer.trim());
  if (params.expiryDate?.trim()) {
    formData.append('expiryDate', params.expiryDate.trim());
  }

  const response = await apiFetch(`/equipment/${equipmentId}/documents`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await extractApiError(response));
  }

  return (await response.json()) as {
    document: EquipmentDocumentDto;
    equipment: EquipmentDto;
  };
}

export async function fetchEquipmentDocumentBlob(
  equipmentId: string,
  docId: string,
  download = false,
): Promise<Blob> {
  const response = await apiFetch(
    `/equipment/${equipmentId}/documents/${docId}/file${download ? '?download=1' : ''}`,
    { method: 'GET' },
  );
  if (!response.ok) {
    throw new Error(await extractApiError(response));
  }
  return response.blob();
}

export async function deleteEquipmentDocument(
  equipmentId: string,
  docId: string,
): Promise<{ id: string; deletedAt: string }> {
  return requestJson<{ id: string; deletedAt: string }>(
    `/equipment/${equipmentId}/documents/${docId}`,
    { method: 'DELETE' },
  );
}

export async function createEquipment(
  payload: CreateEquipmentPayload,
): Promise<EquipmentDto> {
  return requestJson<EquipmentDto>('/equipment', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateEquipment(
  id: string,
  payload: UpdateEquipmentPayload,
): Promise<EquipmentDto> {
  return requestJson<EquipmentDto>(`/equipment/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function renewEquipmentSia(id: string): Promise<EquipmentDto> {
  return requestJson<EquipmentDto>(`/equipment/${id}/renew-sia`, {
    method: 'PATCH',
  });
}

export async function deleteEquipment(
  id: string,
): Promise<{ id: string; code: string; deletedAt: string }> {
  return requestJson<{ id: string; code: string; deletedAt: string }>(
    `/equipment/${id}`,
    {
      method: 'DELETE',
    },
  );
}

export async function fetchDashboardSummary(): Promise<DashboardSummaryDto> {
  return requestJson<DashboardSummaryDto>('/dashboard/summary');
}

export async function fetchOperationalNotifications(): Promise<
  OperationalNotificationDto[]
> {
  return requestJson<OperationalNotificationDto[]>('/dashboard/notifications');
}

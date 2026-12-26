import type {
  CreateEquipmentCategoryPayload,
  EquipmentCategoryDto,
  UpdateEquipmentCategoryPayload,
} from '@apexfleet/shared-types';
import { apiFetch, extractApiError, requestJson } from './auth-fetch';

export async function fetchCategoryList(): Promise<EquipmentCategoryDto[]> {
  return requestJson<EquipmentCategoryDto[]>('/equipment-categories');
}

export async function createCategory(
  payload: CreateEquipmentCategoryPayload,
): Promise<EquipmentCategoryDto> {
  return requestJson<EquipmentCategoryDto>('/equipment-categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCategory(
  id: string,
  payload: UpdateEquipmentCategoryPayload,
): Promise<EquipmentCategoryDto> {
  return requestJson<EquipmentCategoryDto>(`/equipment-categories/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteCategory(
  id: string,
): Promise<{ id: string; name: string; deletedAt: string }> {
  return requestJson<{ id: string; name: string; deletedAt: string }>(
    `/equipment-categories/${id}`,
    { method: 'DELETE' },
  );
}

export async function uploadCategoryPhoto(file: File): Promise<string> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await apiFetch('/equipment-categories/upload', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await extractApiError(response));
  }

  const data = (await response.json()) as { photoUrl: string };
  return data.photoUrl;
}

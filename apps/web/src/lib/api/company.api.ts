import type {
  CompanySettingsDto,
  UpdateCompanySettingsPayload,
} from '@apexfleet/shared-types';
import {
  API_BASE_URL,
  apiFetch,
  extractApiError,
  requestJson,
} from './auth-fetch';

export async function fetchCompanySettings(): Promise<CompanySettingsDto> {
  return requestJson<CompanySettingsDto>(
    '/company-settings',
    { method: 'GET' },
    { skipAuthRedirect: true },
  );
}

export async function updateCompanySettings(
  payload: UpdateCompanySettingsPayload,
): Promise<CompanySettingsDto> {
  return requestJson<CompanySettingsDto>('/company-settings', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function uploadCompanyLogo(
  file: File,
): Promise<CompanySettingsDto> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await apiFetch('/company-settings/logo', {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) throw new Error(await extractApiError(res));
  return (await res.json()) as CompanySettingsDto;
}

export async function deleteCompanyLogo(): Promise<CompanySettingsDto> {
  return requestJson<CompanySettingsDto>('/company-settings/logo', {
    method: 'DELETE',
  });
}

export async function uploadCompanyFavicon(
  file: File,
): Promise<CompanySettingsDto> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await apiFetch('/company-settings/favicon', {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) throw new Error(await extractApiError(res));
  return (await res.json()) as CompanySettingsDto;
}

export async function deleteCompanyFavicon(): Promise<CompanySettingsDto> {
  return requestJson<CompanySettingsDto>('/company-settings/favicon', {
    method: 'DELETE',
  });
}

export function getCompanyLogoUrl(settings: CompanySettingsDto): string | null {
  if (!settings.hasLogo || settings.logoVersion <= 0) return null;
  return `${API_BASE_URL}/company-settings/logo?v=${settings.logoVersion}`;
}

export function getCompanyFaviconUrl(
  settings: CompanySettingsDto,
): string | null {
  if (!settings.hasFavicon || settings.faviconVersion <= 0) return null;
  return `${API_BASE_URL}/company-settings/favicon?v=${settings.faviconVersion}`;
}

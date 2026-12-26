import type {
  MasterImportResultDto,
  MasterImportTarget,
} from '@apexfleet/shared-types';
import { apiFetch, extractApiError } from './auth-fetch';

function getEndpointBase(target: MasterImportTarget): string {
  return target === 'equipment' ? '/equipment' : '/parties';
}

export async function downloadMasterImportTemplate(
  target: MasterImportTarget,
): Promise<string> {
  const response = await apiFetch(
    `${getEndpointBase(target)}/import/template`,
  );

  if (!response.ok) {
    throw new Error(await extractApiError(response));
  }

  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename="?([^"]+)"?/i.exec(disposition);
  const filename =
    match?.[1] ??
    (target === 'equipment'
      ? 'Template_Import_Equipment.xlsx'
      : 'Template_Import_Partners.xlsx');

  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);

  return filename;
}

export async function uploadMasterImportFile(
  target: MasterImportTarget,
  file: File,
  updateExisting: boolean,
): Promise<MasterImportResultDto> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('updateExisting', updateExisting ? 'true' : 'false');

  const response = await apiFetch(`${getEndpointBase(target)}/import`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await extractApiError(response));
  }

  return (await response.json()) as MasterImportResultDto;
}

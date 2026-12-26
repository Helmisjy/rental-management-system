import type {
  ApprovalConfigDto,
  ApprovalModule,
  ApproveStepPayload,
  DocumentApprovalStateDto,
  PendingApprovalAlertDto,
  RejectStepPayload,
  SaveApprovalConfigPayload,
  SubmitApprovalPayload,
} from '@apexfleet/shared-types';
import { requestJson } from './auth-fetch';

export function fetchApprovalConfigs(): Promise<ApprovalConfigDto[]> {
  return requestJson<ApprovalConfigDto[]>('/approvals/configs');
}

export function saveApprovalConfig(
  module: ApprovalModule,
  payload: SaveApprovalConfigPayload,
): Promise<ApprovalConfigDto> {
  return requestJson<ApprovalConfigDto>(`/approvals/configs/${module}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function fetchPendingMyApprovals(): Promise<PendingApprovalAlertDto[]> {
  return requestJson<PendingApprovalAlertDto[]>('/approvals/pending-mine');
}

export function fetchDocumentApprovalState(
  module: ApprovalModule,
  documentId: string,
): Promise<DocumentApprovalStateDto> {
  return requestJson<DocumentApprovalStateDto>(
    `/approvals/document/${module}/${documentId}`,
  );
}

export function submitDocumentApproval(
  payload: SubmitApprovalPayload,
): Promise<DocumentApprovalStateDto> {
  return requestJson<DocumentApprovalStateDto>('/approvals/submit', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function approveWorkflowStep(
  requestId: string,
  payload: ApproveStepPayload = {},
): Promise<DocumentApprovalStateDto> {
  return requestJson<DocumentApprovalStateDto>(
    `/approvals/requests/${requestId}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function rejectWorkflowStep(
  requestId: string,
  payload: RejectStepPayload,
): Promise<DocumentApprovalStateDto> {
  return requestJson<DocumentApprovalStateDto>(
    `/approvals/requests/${requestId}/reject`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

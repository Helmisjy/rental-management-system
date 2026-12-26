export const APPROVAL_MODULES = [
  'QUOTATION',
  'SALES_ORDER',
  'DELIVERY_ORDER',
  'TIMESHEET',
  'INVOICE',
] as const;

export type ApprovalModule = (typeof APPROVAL_MODULES)[number];

export const APPROVAL_APPROVER_TYPES = ['ROLE', 'USER'] as const;
export type ApprovalApproverType = (typeof APPROVAL_APPROVER_TYPES)[number];

export const APPROVAL_REQUEST_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const;
export type ApprovalRequestStatus = (typeof APPROVAL_REQUEST_STATUSES)[number];

export const APPROVAL_STEP_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'SKIPPED',
] as const;
export type ApprovalStepStatus = (typeof APPROVAL_STEP_STATUSES)[number];

export interface ApprovalModuleMeta {
  key: ApprovalModule;
  label: string;
  shortLabel: string;
  finalActionLabel: string;
  description: string;
}

export const APPROVAL_MODULE_CATALOG: ApprovalModuleMeta[] = [
  {
    key: 'QUOTATION',
    label: 'Quotation',
    shortLabel: 'QT',
    finalActionLabel: 'Approve Quotation (Siap Convert ke SO)',
    description: 'Persetujuan berjenjang penawaran harga sebelum dikonversi ke Sales Order.',
  },
  {
    key: 'SALES_ORDER',
    label: 'Sales Order',
    shortLabel: 'SO',
    finalActionLabel: 'Confirm SO (Lock Hard Booking & Auto-Draft DO)',
    description: 'Persetujuan konfirmasi Sales Order sebelum unit dikunci Hard Booking.',
  },
  {
    key: 'DELIVERY_ORDER',
    label: 'Delivery Order',
    shortLabel: 'DO',
    finalActionLabel: 'Authorize Dispatch (Buka Kunci Mark Delivered)',
    description: 'Persetujuan mobilisasi alat berat sebelum unit dikirim ke lokasi proyek.',
  },
  {
    key: 'TIMESHEET',
    label: 'Timesheet',
    shortLabel: 'TS',
    finalActionLabel: 'Approve Timesheet (Siap Ditagihkan di Invoice)',
    description: 'Verifikasi & persetujuan jam kerja lapangan sebelum masuk ke penagihan.',
  },
  {
    key: 'INVOICE',
    label: 'Sales Invoice',
    shortLabel: 'INV',
    finalActionLabel: 'Approve Invoice & Post Auto-Journal GL (PSAK 72)',
    description: 'Otorisasi faktur komersial sebelum dikunci immutable & diposting ke Buku Besar.',
  },
];

export interface ApprovalConfigStepDto {
  id: string;
  stepOrder: number;
  label: string;
  approverType: ApprovalApproverType;
  roleId: string | null;
  roleCode: string | null;
  roleName: string | null;
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
}

export interface ApprovalConfigDto {
  id: string;
  module: ApprovalModule;
  isActive: boolean;
  allowSelfApproval: boolean;
  updatedBy: string | null;
  updatedAt: string;
  steps: ApprovalConfigStepDto[];
}

export interface SaveApprovalConfigStepInput {
  label: string;
  approverType: ApprovalApproverType;
  roleId?: string | null;
  userId?: string | null;
}

export interface SaveApprovalConfigPayload {
  isActive: boolean;
  allowSelfApproval: boolean;
  steps: SaveApprovalConfigStepInput[];
}

export interface ApprovalRequestStepDto {
  id: string;
  stepOrder: number;
  label: string;
  approverType: ApprovalApproverType;
  roleId: string | null;
  roleName: string | null;
  userId: string | null;
  userName: string | null;
  status: ApprovalStepStatus;
  actedById: string | null;
  actedByName: string | null;
  actedAt: string | null;
  comment: string;
}

export interface ApprovalRequestDto {
  id: string;
  module: ApprovalModule;
  documentId: string;
  documentNo: string;
  documentSummary: string;
  submittedById: string | null;
  submittedByName: string;
  status: ApprovalRequestStatus;
  currentStepOrder: number;
  totalSteps: number;
  rejectionReason: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  steps: ApprovalRequestStepDto[];
}

export interface DocumentApprovalStateDto {
  module: ApprovalModule;
  documentId: string;
  matrixActive: boolean;
  allowSelfApproval: boolean;
  configuredStepsCount: number;
  activeRequest: ApprovalRequestDto | null;
  history: ApprovalRequestDto[];
  canCurrentUserAct: boolean;
  blockedReason: string | null;
}

export interface PendingApprovalAlertDto {
  requestId: string;
  module: ApprovalModule;
  documentId: string;
  documentNo: string;
  documentSummary: string;
  currentStepOrder: number;
  totalSteps: number;
  currentStepLabel: string;
  submittedByName: string;
  submittedAt: string;
}

export interface SubmitApprovalPayload {
  module: ApprovalModule;
  documentId: string;
}

export interface ApproveStepPayload {
  comment?: string;
}

export interface RejectStepPayload {
  reason: string;
}

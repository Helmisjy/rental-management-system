'use client';

import type {
  ApprovalModule,
  DocumentApprovalStateDto,
} from '@apexfleet/shared-types';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  GitBranch,
  Loader2,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  approveWorkflowStep,
  fetchDocumentApprovalState,
  rejectWorkflowStep,
  submitDocumentApproval,
} from '@/lib/api/approval.api';
import { formatDisplayDate } from '@/lib/constants/formatters';
import { useI18n } from '@/lib/i18n/i18n-context';

interface ApprovalWorkflowPanelProps {
  module: ApprovalModule;
  documentId: string;
  /** Whether the document is currently in a submittable draft/rejected state */
  canSubmit: boolean;
  /** Any status string from the parent document to trigger a clean re-fetch when it changes */
  documentStatus?: string;
  /** Pre-loaded approval state embedded in the document DTO (0ms instant render + silent sync) */
  initialState?: DocumentApprovalStateDto;
  /** Optional hint from already-loaded approvalConfigs so skeleton shows instantaneously */
  initialMatrixActive?: boolean;
  /** 'vertical' for 1/3 right sticky sidebar rail; 'horizontal' for modal dialogs (DO) */
  variant?: 'vertical' | 'horizontal';
  /** Optional custom submit button label */
  submitLabel?: string;
  /** Called after submit/approve/reject so parent refreshes the document & Bell alerts */
  onWorkflowChanged?: (state: DocumentApprovalStateDto) => Promise<void> | void;
  /** Optional callback to inform parent whether Matrix is currently active & whether DO is approved */
  onStateLoaded?: (state: DocumentApprovalStateDto) => void;
}

export function ApprovalWorkflowPanel({
  module,
  documentId,
  canSubmit,
  documentStatus,
  initialState,
  initialMatrixActive = false,
  variant = 'horizontal',
  submitLabel,
  onWorkflowChanged,
  onStateLoaded,
}: ApprovalWorkflowPanelProps) {
  const { t } = useI18n();
  const effectiveSubmitLabel = submitLabel ?? t('approval.submit');
  const [state, setState] = useState<DocumentApprovalStateDto | null>(
    initialState ?? null,
  );
  const [loading, setLoading] = useState<boolean>(!initialState);
  const [busy, setBusy] = useState(false);
  const [comment, setComment] = useState('');
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Store callbacks in refs so inline arrow props NEVER trigger redundant refetches
  const onStateLoadedRef = useRef(onStateLoaded);
  const onWorkflowChangedRef = useRef(onWorkflowChanged);
  useEffect(() => {
    onStateLoadedRef.current = onStateLoaded;
    onWorkflowChangedRef.current = onWorkflowChanged;
  }, [onStateLoaded, onWorkflowChanged]);

  // Keep instant state synced if parent DTO refreshes (e.g. from list reload)
  useEffect(() => {
    if (initialState && initialState.documentId === documentId) {
      setState(initialState);
      setLoading(false);
      onStateLoadedRef.current?.(initialState);
    }
  }, [initialState, documentId]);

  const hasInitialRef = useRef(Boolean(initialState));
  hasInitialRef.current = Boolean(initialState);

  const loadState = useCallback(
    async (silent = false) => {
      if (!documentId) return;
      if (!silent) setLoading(true);
      setErrorMsg(null);
      try {
        const data = await fetchDocumentApprovalState(module, documentId);
        setState(data);
        onStateLoadedRef.current?.(data);
      } catch {
        // Non-fatal fallback
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [module, documentId],
  );

  useEffect(() => {
    // When initialState is present, render immediately at 0ms and silently revalidate in background
    void loadState(hasInitialRef.current);
  }, [loadState, documentStatus]);

  async function handleSubmit() {
    setBusy(true);
    setErrorMsg(null);
    try {
      const next = await submitDocumentApproval({ module, documentId });
      setState(next);
      onStateLoadedRef.current?.(next);
      await onWorkflowChangedRef.current?.(next);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengajukan approval.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove() {
    if (!state?.activeRequest) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const next = await approveWorkflowStep(state.activeRequest.id, {
        comment: comment.trim() || undefined,
      });
      setComment('');
      setRejectOpen(false);
      setState(next);
      onStateLoadedRef.current?.(next);
      await onWorkflowChangedRef.current?.(next);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyetujui step approval.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleReject() {
    if (!state?.activeRequest) return;
    if (!rejectReason.trim()) {
      setErrorMsg('Alasan penolakan wajib diisi.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const next = await rejectWorkflowStep(state.activeRequest.id, {
        reason: rejectReason.trim(),
      });
      setRejectReason('');
      setRejectOpen(false);
      setState(next);
      onStateLoadedRef.current?.(next);
      await onWorkflowChangedRef.current?.(next);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menolak dokumen.',
      );
    } finally {
      setBusy(false);
    }
  }

  // Instant skeleton while fetching when matrix is known to be active
  if (loading && !state) {
    if (!initialMatrixActive) return null;
    return (
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 space-y-3 animate-pulse">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-slate-200" />
          <div className="space-y-1.5 flex-1">
            <div className="h-3.5 w-36 bg-slate-200 rounded" />
            <div className="h-2.5 w-48 bg-slate-100 rounded" />
          </div>
        </div>
        <div className="space-y-2.5 pt-2">
          <div className="h-16 rounded-xl bg-slate-100" />
          <div className="h-16 rounded-xl bg-slate-100" />
        </div>
      </div>
    );
  }

  if (!state || (!state.matrixActive && !state.activeRequest)) {
    return null;
  }

  const req = state.activeRequest;
  const isPending = req?.status === 'PENDING';
  const isApproved = req?.status === 'APPROVED';
  const isRejected = req?.status === 'REJECTED';
  const isVertical = variant === 'vertical';

  const showSubmitBtn =
    state.matrixActive && canSubmit && !isPending && !isApproved;

  return (
    <div
      className={
        isVertical
          ? 'bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden text-xs flex flex-col'
          : 'p-3.5 sm:p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs'
      }
    >
      {/* Header */}
      <div
        className={
          isVertical
            ? 'px-4 py-3.5 border-b border-slate-200 bg-slate-50/70 space-y-2'
            : 'flex flex-wrap items-center justify-between gap-2'
        }
      >
        <div className="flex items-start gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
            <GitBranch className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="font-extrabold text-slate-900 text-[13px]">
                {t('approval.title')}
              </p>
              {isPending && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                  PENDING · Step {req.currentStepOrder}/{req.totalSteps}
                </span>
              )}
              {isApproved && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                  FULLY APPROVED
                </span>
              )}
              {isRejected && (
                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                  REJECTED
                </span>
              )}
              {!req && state.matrixActive && (
                <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold">
                  {state.configuredStepsCount} Level Wajib
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
              {req
                ? `Diajukan oleh ${req.submittedByName} pada ${formatDisplayDate(req.createdAt)}`
                : `Matrix Approval aktif (${state.configuredStepsCount} step berjenjang). Ajukan untuk memulai proses persetujuan.`}
            </p>
          </div>
        </div>

        {!isVertical && showSubmitBtn && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSubmit()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold shadow-sm"
          >
            {busy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            {effectiveSubmitLabel}
          </button>
        )}
      </div>

      {/* Body */}
      <div className={isVertical ? 'p-4 space-y-3.5' : 'space-y-3'}>
        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Rejection Reason Banner */}
        {isRejected && req.rejectionReason && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px]">
            <span className="font-bold">Alasan Penolakan :</span>{' '}
            {req.rejectionReason}
          </div>
        )}

        {/* Stepper Timeline */}
        {req && req.steps.length > 0 ? (
          isVertical ? (
            <div className="relative space-y-3">
              {req.steps.map((s, idx) => {
                const isCurrent =
                  isPending && s.stepOrder === req.currentStepOrder;
                const isLast = idx === req.steps.length - 1;
                const targetText =
                  s.approverType === 'ROLE'
                    ? `Role : ${s.roleName ?? '-'}`
                    : `User : ${s.userName ?? '-'}`;

                return (
                  <div key={s.id} className="relative flex gap-3">
                    {/* Vertical Connector Line */}
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className={`absolute left-[13px] top-7 bottom-[-14px] w-0.5 ${
                          s.status === 'APPROVED'
                            ? 'bg-emerald-300'
                            : 'bg-slate-200'
                        }`}
                      />
                    )}

                    {/* Step Icon Circle */}
                    <div
                      className={`relative z-10 w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                        s.status === 'APPROVED'
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-600'
                          : s.status === 'REJECTED'
                            ? 'bg-rose-50 border-rose-500 text-rose-600'
                            : isCurrent
                              ? 'bg-amber-50 border-amber-500 text-amber-600'
                              : 'bg-slate-50 border-slate-200 text-slate-400'
                      }`}
                    >
                      {s.status === 'APPROVED' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : s.status === 'REJECTED' ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                    </div>

                    {/* Step Card */}
                    <div
                      className={`flex-1 min-w-0 p-3 rounded-xl border bg-white space-y-1.5 ${
                        s.status === 'APPROVED'
                          ? 'border-emerald-200/90'
                          : s.status === 'REJECTED'
                            ? 'border-rose-300'
                            : isCurrent
                              ? 'border-amber-300 ring-1 ring-amber-200/80 bg-amber-50/20'
                              : 'border-slate-200 opacity-75'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-extrabold text-slate-900 leading-snug">
                          Step {s.stepOrder}. {s.label}
                        </p>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                            s.status === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-700'
                              : s.status === 'REJECTED'
                                ? 'bg-rose-50 text-rose-700'
                                : isCurrent
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {isCurrent ? 'ACTIVE' : s.status}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-500">{targetText}</p>

                      {s.actedByName && (
                        <div className="pt-1.5 border-t border-slate-100 text-[10.5px] text-slate-600 space-y-0.5">
                          <p>
                            Oleh <strong>{s.actedByName}</strong> ·{' '}
                            {formatDisplayDate(s.actedAt)}
                          </p>
                          {s.comment && (
                            <p className="italic text-slate-500">
                              &ldquo;{s.comment}&rdquo;
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
              {req.steps.map((s) => {
                const isCurrent =
                  isPending && s.stepOrder === req.currentStepOrder;
                const targetText =
                  s.approverType === 'ROLE'
                    ? `Role : ${s.roleName ?? '-'}`
                    : `User : ${s.userName ?? '-'}`;

                return (
                  <div
                    key={s.id}
                    className={`p-2.5 rounded-xl border bg-white space-y-1 ${
                      s.status === 'APPROVED'
                        ? 'border-emerald-200'
                        : s.status === 'REJECTED'
                          ? 'border-rose-300'
                          : isCurrent
                            ? 'border-amber-300 ring-1 ring-amber-200'
                            : 'border-slate-200 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[10.5px] font-extrabold text-slate-900 flex items-center gap-1.5 min-w-0">
                        {s.status === 'APPROVED' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : s.status === 'REJECTED' ? (
                          <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        ) : (
                          <Clock
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isCurrent ? 'text-amber-600' : 'text-slate-400'
                            }`}
                          />
                        )}
                        <span className="truncate">
                          Step {s.stepOrder}. {s.label}
                        </span>
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                          s.status === 'APPROVED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : s.status === 'REJECTED'
                              ? 'bg-rose-50 text-rose-700'
                              : isCurrent
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {isCurrent ? 'ACTIVE' : s.status}
                      </span>
                    </div>

                    <p className="text-[10.5px] text-slate-500">{targetText}</p>

                    {s.actedByName && (
                      <p className="text-[10px] text-slate-600 pt-0.5 border-t border-slate-100">
                        Oleh <strong>{s.actedByName}</strong> ·{' '}
                        {formatDisplayDate(s.actedAt)}
                        {s.comment ? ` — "${s.comment}"` : ''}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : (
          isVertical && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-[11px] text-slate-500 text-center">
              Dokumen belum diajukan ke alur persetujuan. Klik tombol di bawah
              untuk memulai <strong>Step 1</strong>.
            </div>
          )
        )}

        {/* Vertical Primary Submit Button */}
        {isVertical && showSubmitBtn && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSubmit()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-colors"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            {effectiveSubmitLabel}
          </button>
        )}

        {/* Action Controls for Current Approver */}
        {isPending && state.canCurrentUserAct && (
          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            {!rejectOpen ? (
              <div
                className={
                  isVertical
                    ? 'space-y-2'
                    : 'flex flex-col sm:flex-row sm:items-center gap-2'
                }
              >
                <input
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={t('approval.commentPlaceholder')}
                  className={
                    isVertical
                      ? 'w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs'
                      : 'flex-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs'
                  }
                />
                <div
                  className={
                    isVertical
                      ? 'grid grid-cols-2 gap-2'
                      : 'flex items-center gap-2 shrink-0'
                  }
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleApprove()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold shadow-sm"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {t('approval.approve')} ({req.currentStepOrder}/{req.totalSteps})
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setRejectOpen(true);
                      setErrorMsg(null);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    {t('approval.reject')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 space-y-2">
                <label className="block font-bold text-rose-900">
                  Alasan Penolakan (Wajib Diisi) *
                </label>
                <textarea
                  rows={2}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Jelaskan alasan revisi / penolakan dokumen..."
                  className="w-full px-3 py-2 rounded-lg border border-rose-200 bg-white text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRejectOpen(false);
                      setRejectReason('');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 font-semibold"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={busy || !rejectReason.trim()}
                    onClick={() => void handleReject()}
                    className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold"
                  >
                    Konfirmasi Reject
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Blocked Reason Pill (SoD or waiting another approver) */}
        {isPending && !state.canCurrentUserAct && state.blockedReason && (
          <div className="p-2.5 rounded-xl bg-amber-50/80 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{state.blockedReason}</span>
          </div>
        )}
      </div>
    </div>
  );
}

interface ApprovalStatusSubBadgeProps {
  state?: DocumentApprovalStateDto;
  /** Show "Perlu Submit Approval" when matrix is active on a draft with no request yet */
  showNeedsSubmit?: boolean;
  /** Show "Approved" indicator (useful for DO DRAFT that passed approval & is ready to deliver) */
  showApproved?: boolean;
}

export function ApprovalStatusSubBadge({
  state,
  showNeedsSubmit = false,
  showApproved = false,
}: ApprovalStatusSubBadgeProps) {
  if (!state?.matrixActive) return null;

  const req = state.activeRequest;
  if (req?.status === 'PENDING') {
    const activeStep =
      req.steps.find((s) => s.stepOrder === req.currentStepOrder) ??
      req.steps.find((s) => s.status === 'PENDING');
    return (
      <span
        className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold whitespace-nowrap"
        title={
          activeStep
            ? `Menunggu Step ${req.currentStepOrder}/${req.totalSteps}: ${activeStep.label}`
            : `Menunggu Approval Step ${req.currentStepOrder}/${req.totalSteps}`
        }
      >
        <Clock className="w-2.5 h-2.5 shrink-0" />
        Step {req.currentStepOrder}/{req.totalSteps}
        {activeStep ? ` · ${activeStep.label}` : ''}
      </span>
    );
  }

  if (req?.status === 'REJECTED') {
    return (
      <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold whitespace-nowrap">
        <XCircle className="w-2.5 h-2.5 shrink-0" />
        Approval Rejected
      </span>
    );
  }

  if (req?.status === 'APPROVED' && showApproved) {
    return (
      <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold whitespace-nowrap">
        <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
        Approval OK
      </span>
    );
  }

  if (!req && showNeedsSubmit) {
    return (
      <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-bold whitespace-nowrap">
        <GitBranch className="w-2.5 h-2.5 shrink-0" />
        Perlu Submit Approval
      </span>
    );
  }

  return null;
}

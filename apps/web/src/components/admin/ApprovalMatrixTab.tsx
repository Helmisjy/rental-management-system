'use client';

import {
  APPROVAL_MODULE_CATALOG,
  type ApprovalApproverType,
  type ApprovalConfigDto,
  type ApprovalModule,
  type RoleDto,
  type SaveApprovalConfigPayload,
  type UserDto,
} from '@apexfleet/shared-types';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  GitBranch,
  Plus,
  RefreshCw,
  Save,
  Shield,
  Trash2,
  User,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { formatDisplayDate } from '@/lib/constants/formatters';

interface ApprovalMatrixTabProps {
  configs: ApprovalConfigDto[];
  roles: RoleDto[];
  users: UserDto[];
  submitting: boolean;
  onSaveConfig: (
    module: ApprovalModule,
    payload: SaveApprovalConfigPayload,
  ) => Promise<void>;
}

interface EditableStepRow {
  rowKey: string;
  label: string;
  approverType: ApprovalApproverType;
  roleId: string;
  userId: string;
}

export function ApprovalMatrixTab({
  configs,
  roles,
  users,
  submitting,
  onSaveConfig,
}: ApprovalMatrixTabProps) {
  const { can } = useAuth();
  const canEdit = can('roles', 'EDIT');

  const [selectedModule, setSelectedModule] =
    useState<ApprovalModule>('QUOTATION');
  const [isActive, setIsActive] = useState(false);
  const [allowSelfApproval, setAllowSelfApproval] = useState(false);
  const [steps, setSteps] = useState<EditableStepRow[]>([]);
  const [dirty, setDirty] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeRoles = useMemo(
    () => roles.filter((r) => r.isActive),
    [roles],
  );
  const activeUsers = useMemo(
    () => users.filter((u) => u.status !== 'INACTIVE'),
    [users],
  );

  const selectedConfig = useMemo(
    () => configs.find((c) => c.module === selectedModule) ?? null,
    [configs, selectedModule],
  );

  const selectedMeta = useMemo(
    () =>
      APPROVAL_MODULE_CATALOG.find((m) => m.key === selectedModule) ??
      APPROVAL_MODULE_CATALOG[0],
    [selectedModule],
  );

  function hydrateFromConfig(cfg: ApprovalConfigDto | null) {
    setErrorMsg(null);
    if (!cfg) {
      setIsActive(false);
      setAllowSelfApproval(false);
      setSteps([]);
      setDirty(false);
      return;
    }
    setIsActive(cfg.isActive);
    setAllowSelfApproval(cfg.allowSelfApproval);
    setSteps(
      cfg.steps.map((s) => ({
        rowKey: s.id,
        label: s.label,
        approverType: s.approverType,
        roleId: s.roleId ?? activeRoles[0]?.id ?? '',
        userId: s.userId ?? activeUsers[0]?.id ?? '',
      })),
    );
    setDirty(false);
  }

  useEffect(() => {
    hydrateFromConfig(selectedConfig);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConfig]);

  function handleAddStep() {
    if (!canEdit) return;
    setSteps((prev) => [
      ...prev,
      {
        rowKey: `step-${Date.now()}-${prev.length + 1}`,
        label: `Approval Level ${prev.length + 1}`,
        approverType: 'ROLE',
        roleId: activeRoles[0]?.id ?? '',
        userId: activeUsers[0]?.id ?? '',
      },
    ]);
    setDirty(true);
  }

  function handleUpdateStep(index: number, patch: Partial<EditableStepRow>) {
    if (!canEdit) return;
    setSteps((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    );
    setDirty(true);
  }

  function handleRemoveStep(index: number) {
    if (!canEdit) return;
    setSteps((prev) => prev.filter((_, idx) => idx !== index));
    setDirty(true);
  }

  function handleMoveStep(index: number, direction: -1 | 1) {
    if (!canEdit) return;
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    setSteps((prev) => {
      const next = prev.slice();
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setDirty(true);
  }

  async function handleSave() {
    if (!canEdit) return;
    setErrorMsg(null);
    if (isActive && steps.length === 0) {
      setErrorMsg(
        'Minimal 1 step approval wajib ditambahkan sebelum mengaktifkan Matrix.',
      );
      return;
    }
    for (let i = 0; i < steps.length; i += 1) {
      const s = steps[i];
      if (!s.label.trim()) {
        setErrorMsg(`Label Step ${i + 1} wajib diisi.`);
        return;
      }
      if (s.approverType === 'ROLE' && !s.roleId) {
        setErrorMsg(`Step ${i + 1}: pilih Role approver terlebih dahulu.`);
        return;
      }
      if (s.approverType === 'USER' && !s.userId) {
        setErrorMsg(`Step ${i + 1}: pilih User approver terlebih dahulu.`);
        return;
      }
    }

    try {
      await onSaveConfig(selectedModule, {
        isActive,
        allowSelfApproval,
        steps: steps.map((s) => ({
          label: s.label.trim(),
          approverType: s.approverType,
          roleId: s.approverType === 'ROLE' ? s.roleId : null,
          userId: s.approverType === 'USER' ? s.userId : null,
        })),
      });
      setDirty(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan Approval Matrix.',
      );
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left: 5 Module List */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <p className="text-xs font-extrabold text-slate-900">
            Modul Approval (5 Modul)
          </p>
          <p className="text-[11px] text-slate-500">
            Pilih modul untuk mengatur urutan step &amp; approver berjenjang.
          </p>
        </div>

        <div className="divide-y divide-slate-100">
          {APPROVAL_MODULE_CATALOG.map((meta) => {
            const cfg = configs.find((c) => c.module === meta.key);
            const active = selectedModule === meta.key;
            const enabled = Boolean(cfg?.isActive);
            const stepCount = cfg?.steps.length ?? 0;

            return (
              <button
                key={meta.key}
                type="button"
                onClick={() => setSelectedModule(meta.key)}
                className={`w-full text-left px-4 py-3 transition-colors flex items-start justify-between gap-2 ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'hover:bg-slate-50 text-slate-800'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${
                        active
                          ? 'bg-white/15 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {meta.shortLabel}
                    </span>
                    <p className="text-xs font-extrabold truncate">
                      {meta.label}
                    </p>
                  </div>
                  <p
                    className={`text-[10.5px] mt-1 ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {stepCount} step dikonfigurasi
                  </p>
                </div>

                <span
                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold uppercase shrink-0 ${
                    enabled
                      ? active
                        ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/30'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : active
                        ? 'bg-white/10 text-slate-300'
                        : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {enabled ? 'ACTIVE' : 'OFF'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Configurable Step Builder */}
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-slate-800" />
              <h3 className="text-sm font-extrabold text-slate-900">
                Approval Matrix — {selectedMeta.label}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {selectedMeta.description}
            </p>
            <p className="text-[11px] text-emerald-700 font-semibold mt-1">
              Aksi Otomatis Step Terakhir : {selectedMeta.finalActionLabel}
            </p>
          </div>

          {canEdit && (
            <div className="flex items-center gap-2 shrink-0">
              {dirty && (
                <button
                  type="button"
                  onClick={() => hydrateFromConfig(selectedConfig)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reset
                </button>
              )}
              <button
                type="button"
                disabled={submitting || !dirty}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                {submitting ? 'Menyimpan...' : 'Simpan Matrix'}
              </button>
            </div>
          )}
        </div>

        <div className="p-4 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 2 Policy Toggles */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label
              className={`p-3.5 rounded-xl border cursor-pointer flex items-start gap-3 transition-colors ${
                isActive
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={isActive}
                onChange={(e) => {
                  setIsActive(e.target.checked);
                  setDirty(true);
                }}
                className="mt-0.5 rounded border-slate-300"
              />
              <div>
                <p className="font-extrabold text-slate-900">
                  Aktifkan Multi-Step Approval Matrix
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Jika <strong>OFF</strong>, modul menggunakan 1-step approval
                  RBAC standar. Jika <strong>ON</strong>, dokumen wajib melewati
                  Step 1..N di bawah.
                </p>
              </div>
            </label>

            <label
              className={`p-3.5 rounded-xl border cursor-pointer flex items-start gap-3 transition-colors ${
                allowSelfApproval
                  ? 'bg-amber-50/70 border-amber-200'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={allowSelfApproval}
                onChange={(e) => {
                  setAllowSelfApproval(e.target.checked);
                  setDirty(true);
                }}
                className="mt-0.5 rounded border-slate-300"
              />
              <div>
                <p className="font-extrabold text-slate-900">
                  Izinkan Self-Approval (Override SoD)
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Default <strong>OFF</strong> (Segregation of Duties ketat:
                  pengaju dilarang menyetujui dokumennya sendiri). Nyalakan jika
                  tim masih ramping.
                </p>
              </div>
            </label>
          </div>

          {/* Step Sequence Builder */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="font-extrabold text-slate-900">
                Urutan Step Approval ({steps.length} Level)
              </p>
              {canEdit && (
                <button
                  type="button"
                  onClick={handleAddStep}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Step
                </button>
              )}
            </div>

            {steps.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-300 text-center text-slate-400">
                Belum ada step approval. Klik <strong>+ Tambah Step</strong>{' '}
                untuk mulai menyusun jenjang persetujuan.
              </div>
            ) : (
              <div className="space-y-2.5">
                {steps.map((step, idx) => (
                  <div
                    key={step.rowKey}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                          Step {idx + 1}
                          {idx === steps.length - 1
                            ? ' (Final — Eksekusi Aksi Modul)'
                            : ''}
                        </span>
                      </div>

                      {canEdit && (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveStep(idx, -1)}
                            title="Geser naik"
                            className="p-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === steps.length - 1}
                            onClick={() => handleMoveStep(idx, 1)}
                            title="Geser turun"
                            className="p-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveStep(idx)}
                            title="Hapus step"
                            className="p-1 rounded-lg text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                      <div className="md:col-span-5">
                        <label className="block text-[10.5px] font-bold text-slate-600 mb-1">
                          Label Step *
                        </label>
                        <input
                          disabled={!canEdit}
                          value={step.label}
                          onChange={(e) =>
                            handleUpdateStep(idx, { label: e.target.value })
                          }
                          placeholder="Contoh: Review Finance Manager"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                        />
                      </div>

                      <div className="md:col-span-3">
                        <label className="block text-[10.5px] font-bold text-slate-600 mb-1">
                          Tipe Approver
                        </label>
                        <select
                          disabled={!canEdit}
                          value={step.approverType}
                          onChange={(e) =>
                            handleUpdateStep(idx, {
                              approverType: e.target
                                .value as ApprovalApproverType,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                        >
                          <option value="ROLE">Role</option>
                          <option value="USER">Specific User</option>
                        </select>
                      </div>

                      <div className="md:col-span-4">
                        <label className="block text-[10.5px] font-bold text-slate-600 mb-1 flex items-center gap-1">
                          {step.approverType === 'ROLE' ? (
                            <>
                              <Shield className="w-3 h-3 text-slate-400" />
                              Pilih Role Approver *
                            </>
                          ) : (
                            <>
                              <User className="w-3 h-3 text-slate-400" />
                              Pilih User Approver *
                            </>
                          )}
                        </label>
                        {step.approverType === 'ROLE' ? (
                          <select
                            disabled={!canEdit}
                            value={step.roleId}
                            onChange={(e) =>
                              handleUpdateStep(idx, { roleId: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                          >
                            {activeRoles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <select
                            disabled={!canEdit}
                            value={step.userId}
                            onChange={(e) =>
                              handleUpdateStep(idx, { userId: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                          >
                            {activeUsers.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.fullName} ({u.roleName})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {selectedConfig?.updatedBy && (
            <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-100 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              Terakhir diperbarui oleh{' '}
              <strong className="text-slate-600">
                {selectedConfig.updatedBy}
              </strong>{' '}
              pada {formatDisplayDate(selectedConfig.updatedAt)}. Perubahan
              Matrix hanya berlaku untuk dokumen yang di-submit berikutnya
              (Audit-Safe Snapshot).
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

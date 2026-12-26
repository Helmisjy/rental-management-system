'use client';

import type {
  CreateRolePayload,
  CreateUserPayload,
  InviteUserPayload,
  RoleDto,
  UpdateUserPayload,
  UserDto,
  UserStatus,
} from '@apexfleet/shared-types';
import {
  AlertCircle,
  KeyRound,
  Mail,
  ShieldPlus,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';

export type UserModalMode = 'invite' | 'create' | 'edit';

interface UserFormModalProps {
  open: boolean;
  mode: UserModalMode;
  editingUser: UserDto | null;
  roles: RoleDto[];
  submitting: boolean;
  onClose: () => void;
  onInvite: (payload: InviteUserPayload) => Promise<void>;
  onCreate: (payload: CreateUserPayload) => Promise<void>;
  onUpdate: (id: string, payload: UpdateUserPayload) => Promise<void>;
}

export function UserFormModal({
  open,
  mode,
  editingUser,
  roles,
  submitting,
  onClose,
  onInvite,
  onCreate,
  onUpdate,
}: UserFormModalProps) {
  const [activeMode, setActiveMode] = useState<UserModalMode>(mode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState<UserStatus>('ACTIVE');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setActiveMode(mode);
    if (mode === 'edit' && editingUser) {
      setFullName(editingUser.fullName);
      setEmail(editingUser.email);
      setPassword('');
      setRoleId(editingUser.roleId);
      setJobTitle(editingUser.jobTitle);
      setDepartment(editingUser.department);
      setStatus(editingUser.status);
    } else {
      const defaultRole =
        roles.find((r) => r.code !== 'SUPER_ADMIN' && r.isActive) ?? roles[0];
      setFullName('');
      setEmail('');
      setPassword('');
      setRoleId(defaultRole?.id ?? '');
      setJobTitle('');
      setDepartment('');
      setStatus('ACTIVE');
    }
  }, [open, mode, editingUser, roles]);

  if (!open || typeof document === 'undefined') return null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    try {
      if (activeMode === 'edit' && editingUser) {
        await onUpdate(editingUser.id, {
          fullName: fullName.trim(),
          roleId,
          jobTitle: jobTitle.trim(),
          department: department.trim(),
          status,
        });
      } else if (activeMode === 'invite') {
        await onInvite({
          fullName: fullName.trim(),
          email: email.trim(),
          roleId,
          jobTitle: jobTitle.trim(),
          department: department.trim(),
        });
      } else {
        if (password.length < 8) {
          setErrorMsg('Password minimal 8 karakter.');
          return;
        }
        await onCreate({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          roleId,
          jobTitle: jobTitle.trim(),
          department: department.trim(),
        });
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses user.');
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              User Management · RBAC
            </p>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              {activeMode === 'invite' ? (
                <Mail className="w-4 h-4 text-sky-600" />
              ) : (
                <UserPlus className="w-4 h-4 text-slate-900" />
              )}
              {activeMode === 'edit'
                ? `Edit User — ${editingUser?.fullName}`
                : activeMode === 'invite'
                  ? 'Invite User via Email (SMTP)'
                  : 'Create User Langsung'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4 text-xs">
          {/* Mode Switcher when creating/inviting */}
          {mode !== 'edit' && (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => {
                  setActiveMode('invite');
                  setErrorMsg(null);
                }}
                className={`py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  activeMode === 'invite'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Mail className="w-3.5 h-3.5 text-sky-600" />
                Invite via Email
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveMode('create');
                  setErrorMsg(null);
                }}
                className={`py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  activeMode === 'create'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5 text-slate-700" />
                Create Langsung
              </button>
            </div>
          )}

          {activeMode === 'invite' && (
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-[11px] text-sky-900">
              Sistem akan mengirim email undangan melalui <strong>SMTP</strong>{' '}
              berisi tautan aktivasi (berlaku 72 jam) agar user membuat
              passwordnya sendiri. Pastikan <code>SMTP_HOST</code>,{' '}
              <code>SMTP_PORT</code>, <code>SMTP_USER</code>, dan{' '}
              <code>SMTP_PASS</code> sudah terisi di <code>apps/api/.env</code>.
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                Nama Lengkap *
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Contoh: Budi Santoso"
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                Email Perusahaan *
              </label>
              <input
                type="email"
                required
                disabled={activeMode === 'edit'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="budi.santoso@apexfleet.co.id"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            {activeMode === 'create' && (
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Password Awal (min. 8 karakter) *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 8 karakter..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                Role Akses *
              </label>
              <select
                required
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
              >
                {roles
                  .filter((r) => r.isActive || r.id === roleId)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.permissions.length} izin)
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Jabatan (Job Title)
              </label>
              <input
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Marketing Executive"
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Departemen
              </label>
              <input
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Commercial / Finance"
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>

            {activeMode === 'edit' && editingUser?.status !== 'INVITED' && (
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Status Akun
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as UserStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                >
                  <option value="ACTIVE">ACTIVE — Dapat login &amp; bekerja</option>
                  <option value="INACTIVE">
                    INACTIVE — Blokir akses login &amp; API
                  </option>
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold shadow-sm"
            >
              {submitting
                ? 'Memproses...'
                : activeMode === 'edit'
                  ? 'Simpan Perubahan'
                  : activeMode === 'invite'
                    ? 'Kirim Undangan Email'
                    : 'Create User'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

interface ResetPasswordModalProps {
  target: UserDto | null;
  submitting: boolean;
  onClose: () => void;
  onReset: (id: string, newPassword: string) => Promise<void>;
}

export function ResetPasswordModal({
  target,
  submitting,
  onClose,
  onReset,
}: ResetPasswordModalProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setNewPassword('');
    setConfirmPassword('');
    setErrorMsg(null);
  }, [target]);

  if (!target || typeof document === 'undefined') return null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!target) return;
    setErrorMsg(null);
    if (newPassword.length < 8) {
      setErrorMsg('Password baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi password tidak cocok.');
      return;
    }
    try {
      await onReset(target.id, newPassword);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal reset password.',
      );
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Admin Password Reset
            </p>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-600" />
              Reset Password — {target.fullName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-3 text-xs">
          <p className="text-slate-600">
            Atur password baru untuk akun{' '}
            <strong className="font-mono text-slate-900">{target.email}</strong>.
          </p>
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {errorMsg}
            </div>
          )}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Password Baru (min. 8 karakter) *
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Konfirmasi Password Baru *
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold"
            >
              {submitting ? 'Menyimpan...' : 'Reset Password'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

interface CreateRoleModalProps {
  open: boolean;
  existingRoles: RoleDto[];
  submitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateRolePayload) => Promise<void>;
}

export function CreateRoleModal({
  open,
  existingRoles,
  submitting,
  onClose,
  onCreate,
}: CreateRoleModalProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [cloneFromRoleId, setCloneFromRoleId] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName('');
    setCode('');
    setDescription('');
    setCloneFromRoleId('');
    setErrorMsg(null);
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  function handleNameChange(val: string) {
    setName(val);
    setCode(
      val
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40),
    );
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    const cloned = existingRoles.find((r) => r.id === cloneFromRoleId);
    try {
      await onCreate({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim(),
        permissions: cloned ? cloned.permissions : [{ module: 'dashboard', action: 'VIEW' }],
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat role.');
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Custom Access Role
            </p>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <ShieldPlus className="w-4 h-4 text-slate-900" />
              Create New Role
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-3.5 text-xs">
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Nama Role *
            </label>
            <input
              required
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Contoh: Branch Manager"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Kode Role *
            </label>
            <input
              required
              value={code}
              onChange={(e) =>
                setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))
              }
              placeholder="BRANCH_MANAGER"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Deskripsi
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ringkasan tanggung jawab role ini..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Salin Awal Izin dari Role (Opsional)
            </label>
            <select
              value={cloneFromRoleId}
              onChange={(e) => setCloneFromRoleId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
            >
              <option value="">Mulai minimal (Dashboard VIEW saja)</option>
              {existingRoles.map((r) => (
                <option key={r.id} value={r.id}>
                  Salin dari {r.name} ({r.permissions.length} izin)
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold"
            >
              {submitting ? 'Membuat...' : 'Create Role'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

'use client';

import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Shield,
  User,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { changeOwnPassword } from '@/lib/api/auth.api';
import { useAuth } from '@/lib/auth/auth-context';
import { formatDisplayDate } from '@/lib/constants/formatters';

interface MyProfileModalProps {
  open: boolean;
  onClose: () => void;
  onNotify: (message: string, variant?: 'success' | 'error') => void;
}

export function MyProfileModal({
  open,
  onClose,
  onNotify,
}: MyProfileModalProps) {
  const { user, permissions } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [open]);

  if (!open || !user || typeof document === 'undefined') return null;

  async function handleChangePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (newPassword.length < 8) {
      setErrorMsg('Password baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi password baru tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      await changeOwnPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMsg('Password akun Anda berhasil diperbarui.');
      onNotify('Password berhasil diperbarui');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengubah password.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Account &amp; Security
            </p>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <User className="w-4 h-4 text-slate-900" />
              My Profile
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

        <div className="p-5 space-y-5 text-xs">
          {/* Profile Summary */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="grid grid-cols-12 gap-2">
              <span className="col-span-4 font-bold text-slate-600 flex justify-between">
                <span>Full Name</span>
                <span className="text-slate-400">:</span>
              </span>
              <span className="col-span-8 font-bold text-slate-900">
                {user.fullName}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2">
              <span className="col-span-4 font-bold text-slate-600 flex justify-between">
                <span>Email</span>
                <span className="text-slate-400">:</span>
              </span>
              <span className="col-span-8 font-mono text-slate-800">
                {user.email}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2">
              <span className="col-span-4 font-bold text-slate-600 flex justify-between">
                <span>Role</span>
                <span className="text-slate-400">:</span>
              </span>
              <span className="col-span-8 inline-flex items-center gap-1.5 font-bold text-sky-800">
                <Shield className="w-3.5 h-3.5 text-sky-600" />
                {user.roleName} ({permissions.length} permissions)
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2">
              <span className="col-span-4 font-bold text-slate-600 flex justify-between">
                <span>Job Title</span>
                <span className="text-slate-400">:</span>
              </span>
              <span className="col-span-8 text-slate-700">
                {user.jobTitle || '-'}
                {user.department ? ` · ${user.department}` : ''}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2">
              <span className="col-span-4 font-bold text-slate-600 flex justify-between">
                <span>Last Login</span>
                <span className="text-slate-400">:</span>
              </span>
              <span className="col-span-8 text-slate-600">
                {formatDisplayDate(user.lastLoginAt)}
              </span>
            </div>
          </div>

          {/* Change Password Form */}
          <form
            onSubmit={(e) => void handleChangePassword(e)}
            className="space-y-3"
          >
            <p className="font-extrabold text-slate-900 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-slate-700" />
              Ganti Password Akun
            </p>

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
            {successMsg && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Password Saat Ini *
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-slate-700"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold"
              >
                {submitting ? 'Menyimpan...' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>,
    document.body,
  );
}

'use client';

import type { VerifyInviteDto } from '@apexfleet/shared-types';
import {
  AlertCircle,
  Boxes,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import {
  acceptInviteRequest,
  verifyInviteTokenRequest,
} from '@/lib/api/auth.api';
import { useAuth } from '@/lib/auth/auth-context';
import { formatDisplayDate } from '@/lib/constants/formatters';

function AcceptInviteContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { applySession } = useAuth();
  const token = searchParams.get('token') ?? '';

  const [verifying, setVerifying] = useState(true);
  const [inviteInfo, setInviteInfo] = useState<VerifyInviteDto | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setVerifyError('Tautan undangan tidak memiliki token aktivasi.');
      setVerifying(false);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const res = await verifyInviteTokenRequest(token);
        if (!cancelled) {
          setInviteInfo(res);
          setFullName(res.fullName);
        }
      } catch (err) {
        if (!cancelled) {
          setVerifyError(
            err instanceof Error
              ? err.message
              : 'Tautan undangan tidak valid atau sudah kedaluwarsa.',
          );
        }
      } finally {
        if (!cancelled) setVerifying(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitError(null);
    if (password.length < 8) {
      setSubmitError('Password minimal 8 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError('Konfirmasi password tidak cocok.');
      return;
    }
    setSubmitting(true);
    try {
      const session = await acceptInviteRequest({
        token,
        password,
        fullName: fullName.trim() || undefined,
      });
      applySession(session);
      router.replace('/');
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Gagal mengaktivasi akun.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5 animate-fade-in-up">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center mx-auto shadow-md">
            <Boxes className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
              Aktivasi Akun ApexFleet RMS
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Undangan Akun Perusahaan · Buat Password Login Anda
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6">
          {verifying ? (
            <div className="py-10 flex flex-col items-center gap-3 text-xs text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-slate-900" />
              <p>Memverifikasi tautan undangan...</p>
            </div>
          ) : verifyError || !inviteInfo ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Undangan Tidak Valid</p>
                  <p className="mt-1">{verifyError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => router.replace('/')}
                className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                Kembali ke Halaman Login
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 text-xs space-y-1">
                <p className="font-bold text-sky-950 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-sky-600" />
                  Undangan Terverifikasi
                </p>
                <p className="text-sky-900">
                  Email : <strong className="font-mono">{inviteInfo.email}</strong>
                </p>
                <p className="text-sky-900">
                  Role : <strong>{inviteInfo.roleName}</strong>
                </p>
                <p className="text-[11px] text-sky-700">
                  Berlaku s.d : {formatDisplayDate(inviteInfo.expiresAt)}
                </p>
              </div>

              {submitError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Lengkap *
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Buat Password Baru (min. 8 karakter) *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 8 karakter..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Konfirmasi Password Baru *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi password..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold shadow-sm"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Mengaktivasi akun...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Aktivasi Akun &amp; Masuk Workspace
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-slate-900" />
        </div>
      }
    >
      <AcceptInviteContent />
    </Suspense>
  );
}

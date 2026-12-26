'use client';

import { AlertCircle, CheckCircle2 } from 'lucide-react';

interface ToastNotificationProps {
  message: string | null;
  variant?: 'success' | 'error';
}

export function ToastNotification({
  message,
  variant = 'success',
}: ToastNotificationProps) {
  if (!message) {
    return null;
  }

  return (
    <div className="fixed bottom-5 right-5 z-[70] flex items-center gap-2.5 px-4 py-3 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg animate-fade-in-up">
      {variant === 'error' ? (
        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
      ) : (
        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
      )}
      <span>{message}</span>
    </div>
  );
}

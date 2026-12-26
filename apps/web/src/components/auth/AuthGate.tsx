'use client';

import { Boxes, Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { LoginScreen } from '@/components/auth/LoginScreen';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n/i18n-context';
import { ErpWorkspaceProvider } from '@/lib/workspace/erp-workspace-context';

export function AuthGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { t } = useI18n();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-sm">
          <Boxes className="w-6 h-6" />
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-slate-900" />
          <span>{t('auth.verifying')}</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <ErpWorkspaceProvider key={user.id}>{children}</ErpWorkspaceProvider>
  );
}

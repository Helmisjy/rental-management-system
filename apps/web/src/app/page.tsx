'use client';

import { Boxes, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { LoginScreen } from '@/components/auth/LoginScreen';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n/i18n-context';
import { getFirstAllowedRoute } from '@/lib/routing/routes';

export default function HomePage() {
  const router = useRouter();
  const { user, loading, can } = useAuth();
  const { t } = useI18n();

  useEffect(() => {
    if (!loading && user) {
      router.replace(getFirstAllowedRoute(can));
    }
  }, [loading, user, can, router]);

  if (loading || user) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-sm">
          <Boxes className="w-6 h-6" />
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-slate-900" />
          <span>
            {user ? t('auth.openingWorkspace') : t('auth.verifying')}
          </span>
        </div>
      </div>
    );
  }

  return <LoginScreen />;
}

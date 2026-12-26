'use client';

import { AlertCircle, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n/i18n-context';
import { getFirstAllowedRoute } from '@/lib/routing/routes';

export default function ErpNotFoundPage() {
  const { can } = useAuth();
  const { t } = useI18n();
  const fallbackHref = getFirstAllowedRoute(can);

  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3 max-w-md w-full shadow-sm">
        <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h2 className="text-base font-extrabold text-slate-900">
          {t('common.notFound')}
        </h2>
        <p className="text-xs text-slate-600">
          {t('common.notFoundDesc')}
        </p>
        <Link
          href={fallbackHref}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {t('common.backToHome')}
        </Link>
      </div>
    </div>
  );
}

'use client';

import { Loader2 } from 'lucide-react';
import { useI18n } from '@/lib/i18n/i18n-context';

export default function ErpRouteLoading() {
  const { t } = useI18n();
  return (
    <div className="min-h-[60vh] flex items-center justify-center animate-fade-in-up">
      <div className="bg-white border border-slate-200 rounded-2xl px-8 py-7 shadow-sm text-center space-y-3 max-w-sm w-full">
        <div className="w-11 h-11 rounded-2xl bg-slate-900 text-white flex items-center justify-center mx-auto shadow-sm">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
        <div>
          <p className="text-sm font-extrabold text-slate-900">
            {t('common.loading')}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {t('common.loadingDesc')}
          </p>
        </div>
      </div>
    </div>
  );
}

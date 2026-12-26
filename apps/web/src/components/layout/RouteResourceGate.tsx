'use client';

import type { RbacModule } from '@apexfleet/shared-types';
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n/i18n-context';
import { getFirstAllowedRoute } from '@/lib/routing/routes';
import {
  RESOURCE_REQUIRED_MODULE,
  useErpWorkspace,
  type ResourceKey,
} from '@/lib/workspace/erp-workspace-context';

interface RouteResourceGateProps {
  title: string;
  requiredModules: RbacModule[];
  resources: ResourceKey[];
  children: ReactNode;
}

export function RouteResourceGate({
  title,
  requiredModules,
  resources,
  children,
}: RouteResourceGateProps) {
  const { can } = useAuth();
  const { t } = useI18n();
  const { loadedKeys, retryingAttempt, refreshResources, showToast } =
    useErpWorkspace();
  const [loadError, setLoadError] = useState<string | null>(null);

  const hasAccess = requiredModules.some((mod) => can(mod, 'VIEW'));
  const resourcesKey = resources.join(',');

  const neededKeys = useMemo(
    () =>
      resources.filter((k) => can(RESOURCE_REQUIRED_MODULE[k], 'VIEW')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [resourcesKey, can],
  );

  const isReady = neededKeys.every((k) => loadedKeys.has(k));

  const syncData = useCallback(
    async (force = false) => {
      if (!hasAccess || neededKeys.length === 0) return;
      setLoadError(null);
      try {
        await refreshResources(neededKeys, force);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : `Gagal menyinkronkan data ${title}.`;
        setLoadError(message);
        showToast(message, 'error');
      }
    },
    [hasAccess, neededKeys, refreshResources, showToast, title],
  );

  useEffect(() => {
    if (!hasAccess) return;
    void syncData(false);
  }, [hasAccess, syncData]);

  if (!hasAccess) {
    const fallbackHref = getFirstAllowedRoute(can);
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center space-y-3 max-w-md w-full shadow-sm">
          <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-base font-extrabold text-slate-900">
            {t('common.accessDenied')}
          </h2>
          <p className="text-xs text-slate-600">
            {t('common.accessDeniedDesc')}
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

  if (!isReady && loadError) {
    return (
      <div className="bg-white border border-amber-200 rounded-2xl p-8 text-center space-y-3 max-w-xl mx-auto mt-12 shadow-sm">
        <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900">
          {t('common.syncDelayed')} — {title}
        </h2>
        <p className="text-xs text-slate-600">
          {loadError}
        </p>
        <button
          type="button"
          onClick={() => void syncData(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          {t('common.resync')}
        </button>
      </div>
    );
  }

  if (!isReady) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="bg-white border border-slate-200 rounded-2xl px-8 py-7 shadow-sm text-center space-y-3 max-w-sm w-full">
          <div className="w-11 h-11 rounded-2xl bg-slate-900 text-white flex items-center justify-center mx-auto shadow-sm">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
          <div>
            <p className="text-sm font-extrabold text-slate-900">
              {t('common.syncing')} {title}...
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {retryingAttempt > 0
                ? `${t('header.syncReconnecting')} (${retryingAttempt}/3)`
                : t('common.syncingDesc')}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

interface InvalidEntityLinkCardProps {
  entityLabel: string;
  backHref: string;
  backLabel: string;
  detailMessage?: string;
}

export function InvalidEntityLinkCard({
  entityLabel,
  backHref,
  backLabel,
  detailMessage,
}: InvalidEntityLinkCardProps) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3 max-w-md w-full shadow-sm">
        <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h2 className="text-base font-extrabold text-slate-900">
          {entityLabel} Tidak Ditemukan
        </h2>
        <p className="text-xs text-slate-600">
          {detailMessage ??
            'Tautan dokumen tidak valid, sudah dihapus, atau Anda tidak memiliki akses.'}
        </p>
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {backLabel}
        </Link>
      </div>
    </div>
  );
}

'use client';

import type { EquipmentDto } from '@apexfleet/shared-types';
import { Loader2 } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { EquipmentManageView } from '@/components/equipment/manage/EquipmentManageView';
import {
  InvalidEntityLinkCard,
  RouteResourceGate,
} from '@/components/layout/RouteResourceGate';
import { fetchEquipmentById } from '@/lib/api/equipment.api';
import { ERP_ROUTES } from '@/lib/routing/routes';
import { decodeEntityUrlId } from '@/lib/routing/url-id';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function EquipmentDetailPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const decodedId = decodeEntityUrlId('eq', params?.token);

  const {
    fleet,
    allocations,
    renewingSia,
    openEquipmentForm,
    openDeleteEquipment,
    handleRenewSia,
    handleReleaseAllocation,
    syncEquipmentInCache,
    showToast,
  } = useErpWorkspace();

  const cachedUnit = decodedId
    ? (fleet.find((u) => u.id === decodedId) ?? null)
    : null;
  const [directUnit, setDirectUnit] = useState<EquipmentDto | null>(null);
  const [fetchingDirect, setFetchingDirect] = useState(false);
  const [directError, setDirectError] = useState<string | null>(null);

  useEffect(() => {
    if (!decodedId || cachedUnit) {
      setDirectUnit(null);
      setDirectError(null);
      return;
    }
    let cancelled = false;
    setFetchingDirect(true);
    setDirectError(null);
    fetchEquipmentById(decodedId)
      .then((res) => {
        if (!cancelled) setDirectUnit(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setDirectError(
            err instanceof Error ? err.message : 'Unit tidak ditemukan.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setFetchingDirect(false);
      });
    return () => {
      cancelled = true;
    };
  }, [decodedId, cachedUnit]);

  const unit = cachedUnit ?? directUnit;

  return (
    <RouteResourceGate
      title="Equipment Detail"
      requiredModules={['equipment']}
      resources={['fleet', 'categories', 'allocations']}
    >
      {!decodedId ? (
        <InvalidEntityLinkCard
          entityLabel="Unit Equipment"
          backHref={ERP_ROUTES.equipment}
          backLabel="Kembali ke Equipment Master"
          detailMessage="Token URL equipment tidak valid atau rusak."
        />
      ) : fetchingDirect && !unit ? (
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin text-slate-900" />
            <span>Memuat detail unit...</span>
          </div>
        </div>
      ) : !unit ? (
        <InvalidEntityLinkCard
          entityLabel="Unit Equipment"
          backHref={ERP_ROUTES.equipment}
          backLabel="Kembali ke Equipment Master"
          detailMessage={directError ?? undefined}
        />
      ) : (
        <EquipmentManageView
          key={unit.id}
          unit={unit}
          allocations={allocations}
          renewingSia={renewingSia}
          onBack={() => router.push(ERP_ROUTES.equipment)}
          onEdit={(u) => openEquipmentForm(u)}
          onDelete={(u) => openDeleteEquipment(u)}
          onRenewSia={handleRenewSia}
          onReleaseAllocation={handleReleaseAllocation}
          onEquipmentUpdated={(updated) => {
            setDirectUnit(updated);
            syncEquipmentInCache(updated);
          }}
          onNotifyInfo={(message, variant) =>
            showToast(message, variant ?? 'success')
          }
        />
      )}
    </RouteResourceGate>
  );
}

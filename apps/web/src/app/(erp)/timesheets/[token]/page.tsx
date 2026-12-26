'use client';

import type { TimesheetHeaderDto } from '@apexfleet/shared-types';
import { Loader2 } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  InvalidEntityLinkCard,
  RouteResourceGate,
} from '@/components/layout/RouteResourceGate';
import { TimesheetSheetView } from '@/components/timesheets/TimesheetSheetView';
import { fetchTimesheetById } from '@/lib/api/commercial.api';
import { ERP_ROUTES } from '@/lib/routing/routes';
import { decodeEntityUrlId } from '@/lib/routing/url-id';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function TimesheetDetailPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const decodedId = decodeEntityUrlId('ts', params?.token);

  const {
    timesheets,
    submittingTs,
    isModuleMatrixActive,
    handleUpdateTimesheet,
    handleExtendTimesheet,
    handleSubmitTimesheet,
    handleApproveTimesheet,
    goToSalesOrder,
    openDeliveryOrderDetail,
    handleApprovalWorkflowChanged,
  } = useErpWorkspace();

  const cachedTs = decodedId
    ? (timesheets.find((t) => t.id === decodedId) ?? null)
    : null;
  const [directTs, setDirectTs] = useState<TimesheetHeaderDto | null>(null);
  const [fetchingDirect, setFetchingDirect] = useState(false);
  const [directError, setDirectError] = useState<string | null>(null);

  const loadDirect = useCallback(async (id: string) => {
    setFetchingDirect(true);
    setDirectError(null);
    try {
      const fresh = await fetchTimesheetById(id);
      setDirectTs(fresh);
    } catch (err) {
      setDirectError(
        err instanceof Error ? err.message : 'Timesheet tidak ditemukan.',
      );
    } finally {
      setFetchingDirect(false);
    }
  }, []);

  useEffect(() => {
    if (!decodedId || cachedTs) {
      setDirectTs(null);
      setDirectError(null);
      return;
    }
    void loadDirect(decodedId);
  }, [decodedId, cachedTs, loadDirect]);

  const activeTs = cachedTs ?? directTs;

  return (
    <RouteResourceGate
      title="Timesheet Detail"
      requiredModules={['timesheets']}
      resources={['timesheets', 'deliveryOrders', 'salesOrders']}
    >
      {!decodedId ? (
        <InvalidEntityLinkCard
          entityLabel="Timesheet"
          backHref={ERP_ROUTES.timesheets}
          backLabel="Kembali ke Daftar Timesheet"
          detailMessage="Token URL Timesheet tidak valid atau rusak."
        />
      ) : fetchingDirect && !activeTs ? (
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin text-slate-900" />
            <span>Memuat detail Timesheet...</span>
          </div>
        </div>
      ) : !activeTs ? (
        <InvalidEntityLinkCard
          entityLabel="Timesheet"
          backHref={ERP_ROUTES.timesheets}
          backLabel="Kembali ke Daftar Timesheet"
          detailMessage={directError ?? undefined}
        />
      ) : (
        <TimesheetSheetView
          key={`${activeTs.id}-${activeTs.endDate}-${activeTs.status}`}
          timesheet={activeTs}
          submitting={submittingTs}
          onBack={() => router.push(ERP_ROUTES.timesheets)}
          onUpdate={async (id, payload) => {
            const updated = await handleUpdateTimesheet(id, payload);
            if (!cachedTs) setDirectTs(updated);
          }}
          onExtendDate={async (id, payload) => {
            const updated = await handleExtendTimesheet(id, payload);
            if (!cachedTs) setDirectTs(updated);
          }}
          onSubmitApproval={async (ts) => {
            const updated = await handleSubmitTimesheet(ts);
            if (updated && !cachedTs) setDirectTs(updated);
          }}
          onApprove={async (ts) => {
            const updated = await handleApproveTimesheet(ts);
            if (updated && !cachedTs) setDirectTs(updated);
          }}
          onOpenSalesOrder={goToSalesOrder}
          onOpenDeliveryOrder={(doId) => void openDeliveryOrderDetail(doId)}
          initialMatrixActive={isModuleMatrixActive('TIMESHEET')}
          onApprovalChanged={async () => {
            await handleApprovalWorkflowChanged('TIMESHEET');
            if (!cachedTs && decodedId) {
              await loadDirect(decodedId);
            }
          }}
        />
      )}
    </RouteResourceGate>
  );
}

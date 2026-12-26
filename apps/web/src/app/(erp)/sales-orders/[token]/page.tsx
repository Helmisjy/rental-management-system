'use client';

import type { SalesOrderDto } from '@apexfleet/shared-types';
import { Loader2 } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  InvalidEntityLinkCard,
  RouteResourceGate,
} from '@/components/layout/RouteResourceGate';
import { SalesOrderSheetView } from '@/components/sales-orders/SalesOrderSheetView';
import { fetchSalesOrderById } from '@/lib/api/commercial.api';
import { ERP_ROUTES } from '@/lib/routing/routes';
import { decodeEntityUrlId } from '@/lib/routing/url-id';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function SalesOrderDetailPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const decodedId = decodeEntityUrlId('so', params?.token);

  const {
    salesOrders,
    categories,
    rates,
    uoms,
    deliveryOrders,
    timesheets,
    invoices,
    submittingSalesOrder,
    isModuleMatrixActive,
    handleUpdateSalesOrder,
    handleConfirmSalesOrder,
    openDeliveryOrderDetail,
    goToTimesheet,
    goToInvoice,
    handleApprovalWorkflowChanged,
  } = useErpWorkspace();

  const cachedSo = decodedId
    ? (salesOrders.find((s) => s.id === decodedId) ?? null)
    : null;
  const [directSo, setDirectSo] = useState<SalesOrderDto | null>(null);
  const [fetchingDirect, setFetchingDirect] = useState(false);
  const [directError, setDirectError] = useState<string | null>(null);

  const loadDirect = useCallback(async (id: string) => {
    setFetchingDirect(true);
    setDirectError(null);
    try {
      const fresh = await fetchSalesOrderById(id);
      setDirectSo(fresh);
    } catch (err) {
      setDirectError(
        err instanceof Error ? err.message : 'Sales Order tidak ditemukan.',
      );
    } finally {
      setFetchingDirect(false);
    }
  }, []);

  useEffect(() => {
    if (!decodedId || cachedSo) {
      setDirectSo(null);
      setDirectError(null);
      return;
    }
    void loadDirect(decodedId);
  }, [decodedId, cachedSo, loadDirect]);

  const activeSo = cachedSo ?? directSo;

  return (
    <RouteResourceGate
      title="Sales Order Detail"
      requiredModules={['sales_orders']}
      resources={[
        'salesOrders',
        'categories',
        'rates',
        'uoms',
        'deliveryOrders',
        'timesheets',
        'invoices',
      ]}
    >
      {!decodedId ? (
        <InvalidEntityLinkCard
          entityLabel="Sales Order"
          backHref={ERP_ROUTES.salesOrders}
          backLabel="Kembali ke Daftar Sales Order"
          detailMessage="Token URL Sales Order tidak valid atau rusak."
        />
      ) : fetchingDirect && !activeSo ? (
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin text-slate-900" />
            <span>Memuat detail Sales Order...</span>
          </div>
        </div>
      ) : !activeSo ? (
        <InvalidEntityLinkCard
          entityLabel="Sales Order"
          backHref={ERP_ROUTES.salesOrders}
          backLabel="Kembali ke Daftar Sales Order"
          detailMessage={directError ?? undefined}
        />
      ) : (
        <SalesOrderSheetView
          key={`${activeSo.id}-${activeSo.updatedAt}`}
          salesOrder={activeSo}
          categories={categories}
          rates={rates}
          uoms={uoms}
          linkedDeliveryOrders={deliveryOrders.filter(
            (d) => d.salesOrderId === activeSo.id,
          )}
          linkedTimesheets={timesheets.filter(
            (t) => t.salesOrderId === activeSo.id,
          )}
          linkedInvoices={invoices.filter(
            (i) => i.salesOrderId === activeSo.id,
          )}
          submitting={submittingSalesOrder}
          onBack={() => router.push(ERP_ROUTES.salesOrders)}
          onUpdate={async (id, payload) => {
            const updated = await handleUpdateSalesOrder(id, payload);
            if (!cachedSo) setDirectSo(updated);
          }}
          onConfirm={async (so) => {
            const confirmed = await handleConfirmSalesOrder(so);
            if (confirmed && !cachedSo) setDirectSo(confirmed);
          }}
          onOpenDeliveryOrder={(item) => void openDeliveryOrderDetail(item)}
          onOpenTimesheet={(ts) => goToTimesheet(ts.id)}
          onOpenInvoice={(inv) => goToInvoice(inv.id)}
          initialMatrixActive={isModuleMatrixActive('SALES_ORDER')}
          onApprovalChanged={async () => {
            await handleApprovalWorkflowChanged('SALES_ORDER');
            if (!cachedSo && decodedId) {
              await loadDirect(decodedId);
            }
          }}
        />
      )}
    </RouteResourceGate>
  );
}

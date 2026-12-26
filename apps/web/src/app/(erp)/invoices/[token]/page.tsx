'use client';

import type { InvoiceDto } from '@apexfleet/shared-types';
import { Loader2 } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { InvoiceSheetView } from '@/components/billing/InvoiceSheetView';
import {
  InvalidEntityLinkCard,
  RouteResourceGate,
} from '@/components/layout/RouteResourceGate';
import { fetchInvoiceById } from '@/lib/api/commercial.api';
import { ERP_ROUTES } from '@/lib/routing/routes';
import { decodeEntityUrlId } from '@/lib/routing/url-id';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function InvoiceDetailPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const decodedId = decodeEntityUrlId('inv', params?.token);

  const {
    invoices,
    journals,
    submittingInv,
    isModuleMatrixActive,
    handleApproveInvoice,
    openInvoicePrint,
    goToSalesOrder,
    goToTimesheet,
    openDeliveryOrderDetail,
    handleApprovalWorkflowChanged,
  } = useErpWorkspace();

  const cachedInv = decodedId
    ? (invoices.find((i) => i.id === decodedId) ?? null)
    : null;
  const [directInv, setDirectInv] = useState<InvoiceDto | null>(null);
  const [fetchingDirect, setFetchingDirect] = useState(false);
  const [directError, setDirectError] = useState<string | null>(null);

  const loadDirect = useCallback(async (id: string) => {
    setFetchingDirect(true);
    setDirectError(null);
    try {
      const fresh = await fetchInvoiceById(id);
      setDirectInv(fresh);
    } catch (err) {
      setDirectError(
        err instanceof Error ? err.message : 'Sales Invoice tidak ditemukan.',
      );
    } finally {
      setFetchingDirect(false);
    }
  }, []);

  useEffect(() => {
    if (!decodedId || cachedInv) {
      setDirectInv(null);
      setDirectError(null);
      return;
    }
    void loadDirect(decodedId);
  }, [decodedId, cachedInv, loadDirect]);

  const activeInv = cachedInv ?? directInv;

  return (
    <RouteResourceGate
      title="Sales Invoice Detail"
      requiredModules={['invoices']}
      resources={['invoices', 'journals']}
    >
      {!decodedId ? (
        <InvalidEntityLinkCard
          entityLabel="Sales Invoice"
          backHref={ERP_ROUTES.invoices}
          backLabel="Kembali ke Daftar Invoice"
          detailMessage="Token URL Sales Invoice tidak valid atau rusak."
        />
      ) : fetchingDirect && !activeInv ? (
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin text-slate-900" />
            <span>Memuat detail Sales Invoice...</span>
          </div>
        </div>
      ) : !activeInv ? (
        <InvalidEntityLinkCard
          entityLabel="Sales Invoice"
          backHref={ERP_ROUTES.invoices}
          backLabel="Kembali ke Daftar Invoice"
          detailMessage={directError ?? undefined}
        />
      ) : (
        <InvoiceSheetView
          key={`${activeInv.id}-${activeInv.updatedAt}`}
          invoice={activeInv}
          journals={journals}
          submitting={submittingInv}
          onBack={() => router.push(ERP_ROUTES.invoices)}
          onApprove={async (inv) => {
            const approved = await handleApproveInvoice(inv);
            if (approved && !cachedInv) setDirectInv(approved);
          }}
          onPrint={openInvoicePrint}
          onOpenSalesOrder={goToSalesOrder}
          onOpenTimesheet={goToTimesheet}
          onOpenDeliveryOrder={(doId) => void openDeliveryOrderDetail(doId)}
          initialMatrixActive={isModuleMatrixActive('INVOICE')}
          onApprovalChanged={async () => {
            await handleApprovalWorkflowChanged('INVOICE');
            if (!cachedInv && decodedId) {
              await loadDirect(decodedId);
            }
          }}
        />
      )}
    </RouteResourceGate>
  );
}

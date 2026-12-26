'use client';

import type { QuotationDto } from '@apexfleet/shared-types';
import { Loader2 } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  InvalidEntityLinkCard,
  RouteResourceGate,
} from '@/components/layout/RouteResourceGate';
import { QuotationFormView } from '@/components/quotations/QuotationFormView';
import { fetchQuotationById } from '@/lib/api/commercial.api';
import { ERP_ROUTES } from '@/lib/routing/routes';
import { decodeEntityUrlId } from '@/lib/routing/url-id';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function QuotationDetailPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const decodedId = decodeEntityUrlId('qt', params?.token);

  const {
    quotations,
    salesOrders,
    customers,
    categories,
    fleet,
    rates,
    uoms,
    products,
    submittingQuotation,
    isModuleMatrixActive,
    handleCreateQuotation,
    handleUpdateQuotation,
    handleCreateAllocation,
    handleSubmitQuotation,
    handleApproveQuotation,
    handleRejectQuotation,
    handleConvertToSalesOrder,
    goToSalesOrder,
    openQuotationPrint,
    handleApprovalWorkflowChanged,
  } = useErpWorkspace();

  const cachedQuotation = decodedId
    ? (quotations.find((q) => q.id === decodedId) ?? null)
    : null;
  const [directQuotation, setDirectQuotation] = useState<QuotationDto | null>(
    null,
  );
  const [fetchingDirect, setFetchingDirect] = useState(false);
  const [directError, setDirectError] = useState<string | null>(null);

  const loadDirect = useCallback(async (id: string) => {
    setFetchingDirect(true);
    setDirectError(null);
    try {
      const fresh = await fetchQuotationById(id);
      setDirectQuotation(fresh);
    } catch (err) {
      setDirectError(
        err instanceof Error ? err.message : 'Quotation tidak ditemukan.',
      );
    } finally {
      setFetchingDirect(false);
    }
  }, []);

  useEffect(() => {
    if (!decodedId || cachedQuotation) {
      setDirectQuotation(null);
      setDirectError(null);
      return;
    }
    void loadDirect(decodedId);
  }, [decodedId, cachedQuotation, loadDirect]);

  const quotation = cachedQuotation ?? directQuotation;
  const linkedSalesOrder = quotation
    ? (salesOrders.find(
        (s) =>
          s.quotationId === quotation.id || s.soNo === quotation.quotationNo,
      ) ?? null)
    : null;

  return (
    <RouteResourceGate
      title="Quotation Detail"
      requiredModules={['quotations']}
      resources={[
        'quotations',
        'parties',
        'categories',
        'fleet',
        'rates',
        'uoms',
        'products',
        'salesOrders',
      ]}
    >
      {!decodedId ? (
        <InvalidEntityLinkCard
          entityLabel="Quotation"
          backHref={ERP_ROUTES.quotations}
          backLabel="Kembali ke Daftar Quotation"
          detailMessage="Token URL Quotation tidak valid atau rusak."
        />
      ) : fetchingDirect && !quotation ? (
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin text-slate-900" />
            <span>Memuat detail Quotation...</span>
          </div>
        </div>
      ) : !quotation ? (
        <InvalidEntityLinkCard
          entityLabel="Quotation"
          backHref={ERP_ROUTES.quotations}
          backLabel="Kembali ke Daftar Quotation"
          detailMessage={directError ?? undefined}
        />
      ) : (
        <QuotationFormView
          key={`${quotation.id}-${quotation.updatedAt}`}
          editingQuotation={quotation}
          linkedSalesOrder={linkedSalesOrder}
          customers={customers}
          categories={categories}
          fleet={fleet}
          rates={rates}
          uoms={uoms}
          products={products}
          submitting={submittingQuotation}
          onCancel={() => router.push(ERP_ROUTES.quotations)}
          onCreate={async (payload) => {
            await handleCreateQuotation(payload);
          }}
          onUpdate={async (id, payload) => {
            const updated = await handleUpdateQuotation(id, payload);
            if (!cachedQuotation) setDirectQuotation(updated);
          }}
          onCreateAllocation={async (payload) => {
            await handleCreateAllocation(payload);
          }}
          onSubmitApproval={async (qt) => {
            const updated = await handleSubmitQuotation(qt);
            if (updated && !cachedQuotation) setDirectQuotation(updated);
          }}
          onApprove={async (qt) => {
            const updated = await handleApproveQuotation(qt);
            if (updated && !cachedQuotation) setDirectQuotation(updated);
          }}
          onReject={async (qt) => {
            const updated = await handleRejectQuotation(qt);
            if (updated && !cachedQuotation) setDirectQuotation(updated);
          }}
          onConvertToSalesOrder={async (qt) => {
            await handleConvertToSalesOrder(qt);
          }}
          onOpenSalesOrder={(so) => goToSalesOrder(so.id)}
          onPrintPreview={openQuotationPrint}
          initialMatrixActive={isModuleMatrixActive('QUOTATION')}
          onApprovalChanged={async () => {
            await handleApprovalWorkflowChanged('QUOTATION');
            if (!cachedQuotation && decodedId) {
              await loadDirect(decodedId);
            }
          }}
        />
      )}
    </RouteResourceGate>
  );
}

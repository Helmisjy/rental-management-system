'use client';

import { useRouter } from 'next/navigation';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { QuotationFormView } from '@/components/quotations/QuotationFormView';
import { ERP_ROUTES } from '@/lib/routing/routes';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function NewQuotationPage() {
  const router = useRouter();
  const {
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

  return (
    <RouteResourceGate
      title="Create Quotation"
      requiredModules={['quotations']}
      resources={[
        'quotations',
        'parties',
        'categories',
        'fleet',
        'rates',
        'uoms',
        'products',
      ]}
    >
      <QuotationFormView
        key="new-quotation"
        editingQuotation={null}
        linkedSalesOrder={null}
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
          await handleUpdateQuotation(id, payload);
        }}
        onCreateAllocation={async (payload) => {
          await handleCreateAllocation(payload);
        }}
        onSubmitApproval={async (qt) => {
          await handleSubmitQuotation(qt);
        }}
        onApprove={async (qt) => {
          await handleApproveQuotation(qt);
        }}
        onReject={async (qt) => {
          await handleRejectQuotation(qt);
        }}
        onConvertToSalesOrder={async (qt) => {
          await handleConvertToSalesOrder(qt);
        }}
        onOpenSalesOrder={(so) => goToSalesOrder(so.id)}
        onPrintPreview={openQuotationPrint}
        initialMatrixActive={isModuleMatrixActive('QUOTATION')}
        onApprovalChanged={() => handleApprovalWorkflowChanged('QUOTATION')}
      />
    </RouteResourceGate>
  );
}

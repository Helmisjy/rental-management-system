'use client';

import { useState } from 'react';
import { GenerateInvoiceModal } from '@/components/billing/GenerateInvoiceModal';
import { InvoiceListView } from '@/components/billing/InvoiceListView';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function InvoicesPage() {
  const {
    invoices,
    salesOrders,
    timesheets,
    deliveryOrders,
    submittingInv,
    goToInvoice,
    openInvoicePrint,
    handleGenerateInvoice,
    handleDeleteInvoice,
  } = useErpWorkspace();

  const [generateOpen, setGenerateOpen] = useState(false);

  return (
    <RouteResourceGate
      title="Sales Invoices"
      requiredModules={['invoices']}
      resources={[
        'invoices',
        'salesOrders',
        'timesheets',
        'deliveryOrders',
        'journals',
      ]}
    >
      <InvoiceListView
        invoices={invoices}
        onOpenGenerate={() => setGenerateOpen(true)}
        onOpenSheet={(inv) => goToInvoice(inv.id)}
        onPrint={openInvoicePrint}
        onDelete={(inv) => void handleDeleteInvoice(inv)}
      />

      <GenerateInvoiceModal
        open={generateOpen}
        salesOrders={salesOrders}
        timesheets={timesheets}
        deliveryOrders={deliveryOrders}
        invoices={invoices}
        submitting={submittingInv}
        onClose={() => setGenerateOpen(false)}
        onGenerate={async (payload) => {
          await handleGenerateInvoice(payload);
        }}
      />
    </RouteResourceGate>
  );
}

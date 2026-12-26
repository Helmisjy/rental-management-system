'use client';

import { useRouter } from 'next/navigation';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { QuotationListView } from '@/components/quotations/QuotationListView';
import { ERP_ROUTES } from '@/lib/routing/routes';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function QuotationsPage() {
  const router = useRouter();
  const {
    quotations,
    goToQuotation,
    handleDeleteQuotation,
    openQuotationPrint,
  } = useErpWorkspace();

  return (
    <RouteResourceGate
      title="Quotations"
      requiredModules={['quotations']}
      resources={['quotations']}
    >
      <QuotationListView
        quotations={quotations}
        onCreateNew={() => router.push(ERP_ROUTES.quotationNew)}
        onEdit={(qt) => goToQuotation(qt.id)}
        onDelete={(qt) => void handleDeleteQuotation(qt)}
        onPrintPreview={openQuotationPrint}
      />
    </RouteResourceGate>
  );
}

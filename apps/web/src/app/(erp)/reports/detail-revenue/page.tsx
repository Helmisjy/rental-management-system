'use client';

import { DetailRevenueReportView } from '@/components/accounting/DetailRevenueReportView';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function DetailRevenueReportPage() {
  const { customers, showToast } = useErpWorkspace();

  return (
    <RouteResourceGate
      title="Detail Revenue Report"
      requiredModules={['detail_revenue']}
      resources={['parties']}
    >
      <DetailRevenueReportView customers={customers} onNotify={showToast} />
    </RouteResourceGate>
  );
}

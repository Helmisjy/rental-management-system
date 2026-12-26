'use client';

import { useRouter } from 'next/navigation';
import { ExecutiveDashboardView } from '@/components/dashboard/ExecutiveDashboardView';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { ERP_ROUTES } from '@/lib/routing/routes';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function DashboardPage() {
  const router = useRouter();
  const { fleet, summary, openEquipmentDrawer, openEquipmentForm } =
    useErpWorkspace();

  return (
    <RouteResourceGate
      title="Executive Dashboard"
      requiredModules={['dashboard']}
      resources={['fleet', 'categories', 'deliveryOrders', 'summary']}
    >
      <ExecutiveDashboardView
        fleet={fleet}
        summary={summary}
        onOpenEquipmentMaster={() => router.push(ERP_ROUTES.equipment)}
        onInspectUnit={(unit) => openEquipmentDrawer(unit, 'overview')}
        onOpenAddModal={() => openEquipmentForm(null)}
      />
    </RouteResourceGate>
  );
}

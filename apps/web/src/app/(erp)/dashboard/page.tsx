'use client';

import { BarChart3, LayoutDashboard } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ExecutiveDashboardView } from '@/components/dashboard/ExecutiveDashboardView';
import { FleetProductivityView } from '@/components/dashboard/FleetProductivityView';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { useI18n } from '@/lib/i18n/i18n-context';
import { ERP_ROUTES } from '@/lib/routing/routes';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

type DashboardTabKey = 'executive' | 'productivity';

export default function DashboardPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<DashboardTabKey>('executive');
  const { fleet, summary, openEquipmentDrawer, openEquipmentForm } =
    useErpWorkspace();

  return (
    <RouteResourceGate
      title="Executive Dashboard"
      requiredModules={['dashboard']}
      resources={['fleet', 'categories', 'deliveryOrders', 'summary']}
    >
      <div className="space-y-5">
        {/* Dashboard Tab Navigation */}
        <div className="border-b border-slate-200 flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('executive')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold border-b-2 transition-colors whitespace-nowrap -mb-px ${
              activeTab === 'executive'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            {t('dashboard.tabExecutive')}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('productivity')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold border-b-2 transition-colors whitespace-nowrap -mb-px ${
              activeTab === 'productivity'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            {t('dashboard.tabProductivity')}
          </button>
        </div>

        {/* Active Tab Content */}
        {activeTab === 'executive' ? (
          <ExecutiveDashboardView
            fleet={fleet}
            summary={summary}
            onOpenEquipmentMaster={() => router.push(ERP_ROUTES.equipment)}
            onInspectUnit={(unit) => openEquipmentDrawer(unit, 'overview')}
            onOpenAddModal={() => openEquipmentForm(null)}
          />
        ) : (
          <FleetProductivityView />
        )}
      </div>
    </RouteResourceGate>
  );
}

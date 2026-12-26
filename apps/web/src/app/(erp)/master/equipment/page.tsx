'use client';

import type {
  MasterImportResultDto,
  MasterImportTarget,
} from '@apexfleet/shared-types';
import { useState } from 'react';
import {
  EquipmentMasterView,
  type EquipmentStatusFilter,
} from '@/components/equipment/EquipmentMasterView';
import { MasterImportModal } from '@/components/ui/MasterImportModal';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function EquipmentMasterPage() {
  const {
    fleet,
    categories,
    allocations,
    openEquipmentDrawer,
    openEquipmentForm,
    openDeleteEquipment,
    goToEquipment,
    refreshResources,
    showToast,
  } = useErpWorkspace();

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] =
    useState<EquipmentStatusFilter>('ALL');
  const [importTarget, setImportTarget] = useState<MasterImportTarget | null>(
    null,
  );

  return (
    <RouteResourceGate
      title="Equipment Master"
      requiredModules={['equipment']}
      resources={['fleet', 'categories', 'deliveryOrders']}
    >
      <EquipmentMasterView
        fleet={fleet}
        categories={categories}
        allocations={allocations}
        searchQuery={searchQuery}
        categoryFilter={categoryFilter}
        statusFilter={statusFilter}
        onSearchChange={setSearchQuery}
        onCategoryChange={setCategoryFilter}
        onStatusChange={setStatusFilter}
        onViewDetails={(unit) => openEquipmentDrawer(unit, 'overview')}
        onManage={(unit) => goToEquipment(unit.id)}
        onEdit={(unit) => openEquipmentForm(unit)}
        onDelete={(unit) => openDeleteEquipment(unit)}
        onOpenAddModal={() => openEquipmentForm(null)}
        onOpenImportModal={() => setImportTarget('equipment')}
      />

      <MasterImportModal
        target={importTarget}
        onClose={() => setImportTarget(null)}
        onImported={async (
          _target: MasterImportTarget,
          res: MasterImportResultDto,
        ) => {
          await refreshResources(['fleet', 'categories', 'summary'], true);
          showToast(
            `Import Equipment selesai: ${res.createdCount} baru, ${res.updatedCount} diupdate, ${res.skippedCount} dilewati`,
          );
        }}
      />
    </RouteResourceGate>
  );
}

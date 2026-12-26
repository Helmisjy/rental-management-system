'use client';

import type { UomDto } from '@apexfleet/shared-types';
import { useState } from 'react';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { UomFormModal } from '@/components/uom/UomFormModal';
import { UomMasterView } from '@/components/uom/UomMasterView';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function UomsPage() {
  const { uoms, handleCreateUom, handleUpdateUom, handleDeleteUom } =
    useErpWorkspace();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UomDto | null>(null);
  const [submitting, setSubmitting] = useState(false);

  return (
    <RouteResourceGate
      title="Unit of Measure"
      requiredModules={['uoms']}
      resources={['uoms']}
    >
      <UomMasterView
        uoms={uoms}
        onOpenAddModal={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onEdit={(uom) => {
          setEditing(uom);
          setModalOpen(true);
        }}
        onDelete={(uom) => void handleDeleteUom(uom)}
      />

      <UomFormModal
        open={modalOpen}
        editingUom={editing}
        submitting={submitting}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onCreate={async (payload) => {
          setSubmitting(true);
          try {
            await handleCreateUom(payload);
          } finally {
            setSubmitting(false);
          }
        }}
        onUpdate={async (id, payload) => {
          setSubmitting(true);
          try {
            await handleUpdateUom(id, payload);
          } finally {
            setSubmitting(false);
          }
        }}
      />
    </RouteResourceGate>
  );
}

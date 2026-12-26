'use client';

import type { ReferenceRateDto } from '@apexfleet/shared-types';
import { useState } from 'react';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { ReferenceRateFormModal } from '@/components/rates/ReferenceRateFormModal';
import { ReferenceRateView } from '@/components/rates/ReferenceRateView';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function ReferenceRatesPage() {
  const {
    rates,
    categories,
    handleCreateRate,
    handleUpdateRate,
    handleDeleteRate,
  } = useErpWorkspace();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ReferenceRateDto | null>(null);
  const [submitting, setSubmitting] = useState(false);

  return (
    <RouteResourceGate
      title="Reference Rates"
      requiredModules={['rates']}
      resources={['rates', 'categories']}
    >
      <ReferenceRateView
        rates={rates}
        categories={categories}
        onOpenAddModal={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onEdit={(rate) => {
          setEditing(rate);
          setModalOpen(true);
        }}
        onDelete={(rate) => void handleDeleteRate(rate)}
      />

      <ReferenceRateFormModal
        open={modalOpen}
        categories={categories}
        editingRate={editing}
        submitting={submitting}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onCreate={async (payload) => {
          setSubmitting(true);
          try {
            await handleCreateRate(payload);
          } finally {
            setSubmitting(false);
          }
        }}
        onUpdate={async (id, payload) => {
          setSubmitting(true);
          try {
            await handleUpdateRate(id, payload);
          } finally {
            setSubmitting(false);
          }
        }}
      />
    </RouteResourceGate>
  );
}

'use client';

import type {
  MasterImportResultDto,
  MasterImportTarget,
  PartyDto,
} from '@apexfleet/shared-types';
import { useState } from 'react';
import { MasterImportModal } from '@/components/ui/MasterImportModal';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { PartyFormModal } from '@/components/parties/PartyFormModal';
import { PartyMasterView } from '@/components/parties/PartyMasterView';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function PartiesPage() {
  const {
    parties,
    handleCreateParty,
    handleUpdateParty,
    handleDeleteParty,
    refreshResources,
    showToast,
  } = useErpWorkspace();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PartyDto | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [importTarget, setImportTarget] = useState<MasterImportTarget | null>(
    null,
  );

  return (
    <RouteResourceGate
      title="Customers & Vendors"
      requiredModules={['parties']}
      resources={['parties']}
    >
      <PartyMasterView
        parties={parties}
        onOpenAddModal={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onOpenImportModal={() => setImportTarget('parties')}
        onEdit={(party) => {
          setEditing(party);
          setModalOpen(true);
        }}
        onDelete={(party) => void handleDeleteParty(party)}
      />

      <PartyFormModal
        open={modalOpen}
        editingParty={editing}
        submitting={submitting}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onCreate={async (payload) => {
          setSubmitting(true);
          try {
            await handleCreateParty(payload);
          } finally {
            setSubmitting(false);
          }
        }}
        onUpdate={async (id, payload) => {
          setSubmitting(true);
          try {
            await handleUpdateParty(id, payload);
          } finally {
            setSubmitting(false);
          }
        }}
      />

      <MasterImportModal
        target={importTarget}
        onClose={() => setImportTarget(null)}
        onImported={async (
          _target: MasterImportTarget,
          res: MasterImportResultDto,
        ) => {
          await refreshResources(['parties'], true);
          showToast(
            `Import Partners selesai: ${res.createdCount} baru, ${res.updatedCount} diupdate, ${res.skippedCount} dilewati`,
          );
        }}
      />
    </RouteResourceGate>
  );
}

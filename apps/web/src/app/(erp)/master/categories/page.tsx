'use client';

import type { EquipmentCategoryDto } from '@apexfleet/shared-types';
import { useState } from 'react';
import { CategoryFormModal } from '@/components/categories/CategoryFormModal';
import { DeleteCategoryDialog } from '@/components/categories/DeleteCategoryDialog';
import { EquipmentCategoryView } from '@/components/categories/EquipmentCategoryView';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function CategoriesPage() {
  const {
    categories,
    handleCreateCategory,
    handleUpdateCategory,
    handleDeleteCategory,
  } = useErpWorkspace();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EquipmentCategoryDto | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingTarget, setDeletingTarget] =
    useState<EquipmentCategoryDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  return (
    <RouteResourceGate
      title="Equipment Categories"
      requiredModules={['categories']}
      resources={['categories']}
    >
      <EquipmentCategoryView
        categories={categories}
        onOpenAddModal={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onEdit={(cat) => {
          setEditing(cat);
          setModalOpen(true);
        }}
        onDelete={(cat) => {
          setDeleteError(null);
          setDeletingTarget(cat);
        }}
      />

      <CategoryFormModal
        open={modalOpen}
        editingCategory={editing}
        submitting={submitting}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onCreate={async (payload) => {
          setSubmitting(true);
          try {
            await handleCreateCategory(payload);
          } finally {
            setSubmitting(false);
          }
        }}
        onUpdate={async (id, payload) => {
          setSubmitting(true);
          try {
            await handleUpdateCategory(id, payload);
          } finally {
            setSubmitting(false);
          }
        }}
      />

      <DeleteCategoryDialog
        category={deletingTarget}
        deleting={deleting}
        errorMessage={deleteError}
        onCancel={() => {
          setDeletingTarget(null);
          setDeleteError(null);
        }}
        onConfirm={async (cat) => {
          setDeleting(true);
          setDeleteError(null);
          try {
            await handleDeleteCategory(cat);
            setDeletingTarget(null);
          } catch (err) {
            setDeleteError(
              err instanceof Error ? err.message : 'Gagal menghapus kategori',
            );
          } finally {
            setDeleting(false);
          }
        }}
      />
    </RouteResourceGate>
  );
}

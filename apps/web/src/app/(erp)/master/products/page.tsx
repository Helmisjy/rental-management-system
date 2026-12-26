'use client';

import type { ProductDto } from '@apexfleet/shared-types';
import { useState } from 'react';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { ProductFormModal } from '@/components/products/ProductFormModal';
import { ProductMasterView } from '@/components/products/ProductMasterView';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function ProductsPage() {
  const {
    products,
    uoms,
    handleCreateProduct,
    handleUpdateProduct,
    handleDeleteProduct,
  } = useErpWorkspace();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductDto | null>(null);
  const [submitting, setSubmitting] = useState(false);

  return (
    <RouteResourceGate
      title="Products & CoA"
      requiredModules={['products']}
      resources={['products', 'uoms']}
    >
      <ProductMasterView
        products={products}
        onOpenAddModal={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onEdit={(product) => {
          setEditing(product);
          setModalOpen(true);
        }}
        onDelete={(product) => void handleDeleteProduct(product)}
      />

      <ProductFormModal
        open={modalOpen}
        editingProduct={editing}
        uoms={uoms}
        submitting={submitting}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onCreate={async (payload) => {
          setSubmitting(true);
          try {
            await handleCreateProduct(payload);
          } finally {
            setSubmitting(false);
          }
        }}
        onUpdate={async (id, payload) => {
          setSubmitting(true);
          try {
            await handleUpdateProduct(id, payload);
          } finally {
            setSubmitting(false);
          }
        }}
      />
    </RouteResourceGate>
  );
}

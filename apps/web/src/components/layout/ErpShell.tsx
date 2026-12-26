'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useState, type ReactNode } from 'react';
import { MyProfileModal } from '@/components/auth/MyProfileModal';
import { InvoicePrintPreviewModal } from '@/components/billing/InvoicePrintPreviewModal';
import {
  DeliverOrderModal,
  DeliveryOrderDetailModal,
  ReturnOrderModal,
} from '@/components/delivery-orders/DeliveryOrderModals';
import { DeleteEquipmentDialog } from '@/components/equipment/DeleteEquipmentDialog';
import { EquipmentDetailDrawer } from '@/components/equipment/EquipmentDetailDrawer';
import { EquipmentFormModal } from '@/components/equipment/EquipmentFormModal';
import { EnterpriseSidebar } from '@/components/layout/EnterpriseSidebar';
import { TopHeader } from '@/components/layout/TopHeader';
import { QuotationPrintPreviewModal } from '@/components/quotations/QuotationPrintPreviewModal';
import { ToastNotification } from '@/components/ui/ToastNotification';
import { ERP_ROUTES, resolveApprovalAlertHref } from '@/lib/routing/routes';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

function ShellTopHeader({
  sidebarCollapsed,
  onToggleDesktopSidebar,
  onToggleMobileSidebar,
}: {
  sidebarCollapsed: boolean;
  onToggleDesktopSidebar: () => void;
  onToggleMobileSidebar: () => void;
}) {
  const router = useRouter();
  const {
    pendingApprovals,
    operationalNotifications,
    headerSyncStatus,
    headerSyncLabel,
    openProfileModal,
    goToEquipment,
  } = useErpWorkspace();

  return (
    <TopHeader
      pendingApprovals={pendingApprovals}
      operationalNotifications={operationalNotifications}
      sidebarCollapsed={sidebarCollapsed}
      syncStatus={headerSyncStatus}
      syncLabel={headerSyncLabel}
      onToggleDesktopSidebar={onToggleDesktopSidebar}
      onToggleMobileSidebar={onToggleMobileSidebar}
      onOpenOperationalNotification={(alert) => {
        if (alert.type === 'SO_AWAITING_DO') {
          router.push(ERP_ROUTES.deliveryOrders);
        } else if (alert.type === 'DO_PENDING_DISPATCH') {
          router.push(ERP_ROUTES.deliveryOrdersPending);
        } else if (alert.type === 'SIA_EXPIRING') {
          goToEquipment(alert.targetId);
        }
      }}
      onOpenPendingApproval={(alert) =>
        router.push(resolveApprovalAlertHref(alert))
      }
      onOpenProfile={openProfileModal}
      onOpenUsersAccess={() => router.push(ERP_ROUTES.adminUsers)}
    />
  );
}

function ShellGlobalModals() {
  const {
    categories,
    invoices,
    toast,
    showToast,
    selectedEquipment,
    equipmentDrawerTab,
    openEquipmentDrawer,
    closeEquipmentDrawer,
    equipmentFormOpen,
    editingEquipment,
    submittingEquipment,
    openEquipmentForm,
    closeEquipmentForm,
    deletingEquipmentTarget,
    deletingEquipment,
    openDeleteEquipment,
    closeDeleteEquipment,
    renewingSia,
    detailDoTarget,
    deliverTarget,
    returnTarget,
    submittingDo,
    closeDeliveryOrderDetail,
    openDeliverOrder,
    closeDeliverOrder,
    openReturnOrder,
    closeReturnOrder,
    previewQuotation,
    closeQuotationPrint,
    previewInvoice,
    closeInvoicePrint,
    profileModalOpen,
    closeProfileModal,
    goToInvoice,
    handleCreateEquipment,
    handleUpdateEquipment,
    handleRenewSia,
    handleConfirmDeleteEquipment,
    handleDeliverOrder,
    handleReturnOrder,
    handleApprovalWorkflowChanged,
  } = useErpWorkspace();

  return (
    <>
      <EquipmentDetailDrawer
        unit={selectedEquipment}
        activeTab={equipmentDrawerTab}
        renewingSia={renewingSia}
        onChangeTab={(tab) => {
          if (selectedEquipment) openEquipmentDrawer(selectedEquipment, tab);
        }}
        onClose={closeEquipmentDrawer}
        onEdit={(unit) => openEquipmentForm(unit)}
        onDelete={(unit) => openDeleteEquipment(unit)}
        onRenewSia={handleRenewSia}
      />

      <EquipmentFormModal
        open={equipmentFormOpen}
        categories={categories}
        editingUnit={editingEquipment}
        submitting={submittingEquipment}
        onClose={closeEquipmentForm}
        onCreate={async (payload) => {
          await handleCreateEquipment(payload);
        }}
        onUpdate={async (id, payload) => {
          await handleUpdateEquipment(id, payload);
        }}
      />

      <DeleteEquipmentDialog
        unit={deletingEquipmentTarget}
        deleting={deletingEquipment}
        onCancel={closeDeleteEquipment}
        onConfirm={handleConfirmDeleteEquipment}
      />

      <DeliveryOrderDetailModal
        target={detailDoTarget}
        invoices={invoices}
        onClose={closeDeliveryOrderDetail}
        onOpenDeliver={openDeliverOrder}
        onOpenReturn={openReturnOrder}
        onOpenInvoice={(inv) => {
          closeDeliveryOrderDetail();
          goToInvoice(inv.id);
        }}
        onApprovalChanged={() =>
          handleApprovalWorkflowChanged('DELIVERY_ORDER')
        }
      />

      <DeliverOrderModal
        target={deliverTarget}
        submitting={submittingDo}
        onClose={closeDeliverOrder}
        onConfirmDeliver={async (id, payload) => {
          await handleDeliverOrder(id, payload);
        }}
      />

      <ReturnOrderModal
        target={returnTarget}
        submitting={submittingDo}
        onClose={closeReturnOrder}
        onConfirmReturn={async (id, payload) => {
          await handleReturnOrder(id, payload);
        }}
      />

      <QuotationPrintPreviewModal
        quotation={previewQuotation}
        onClose={closeQuotationPrint}
      />

      <InvoicePrintPreviewModal
        invoice={previewInvoice}
        onClose={closeInvoicePrint}
      />

      <MyProfileModal
        open={profileModalOpen}
        onClose={closeProfileModal}
        onNotify={showToast}
      />

      <ToastNotification
        message={toast?.message ?? null}
        variant={toast?.variant ?? 'success'}
      />
    </>
  );
}

/**
 * Isolated ERP Shell: does NOT subscribe to ErpWorkspaceContext directly,
 * so Sidebar and route children never re-render when sync status or modal state ticks.
 */
export function ErpShell({ children }: { children: ReactNode }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const handleCloseMobile = useCallback(() => setMobileSidebarOpen(false), []);
  const handleToggleDesktop = useCallback(
    () => setSidebarCollapsed((prev) => !prev),
    [],
  );
  const handleToggleMobile = useCallback(
    () => setMobileSidebarOpen((prev) => !prev),
    [],
  );

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <EnterpriseSidebar
        collapsed={sidebarCollapsed}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={handleCloseMobile}
      />

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <ShellTopHeader
          sidebarCollapsed={sidebarCollapsed}
          onToggleDesktopSidebar={handleToggleDesktop}
          onToggleMobileSidebar={handleToggleMobile}
        />

        <main className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="max-w-[1600px] w-full mx-auto">{children}</div>
        </main>
      </div>

      <ShellGlobalModals />
    </div>
  );
}

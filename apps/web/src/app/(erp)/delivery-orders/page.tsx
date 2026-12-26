'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import {
  DeliveryOrderListView,
  type DoQueueTab,
} from '@/components/delivery-orders/DeliveryOrderListView';
import { CreateDeliveryOrderModal } from '@/components/delivery-orders/DeliveryOrderModals';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

function DeliveryOrdersPageInner() {
  const searchParams = useSearchParams();
  const queueParam = searchParams.get('queue');
  const initialQueueTab: DoQueueTab =
    queueParam === 'pending'
      ? 'PENDING_DISPATCH'
      : queueParam === 'delivered'
        ? 'DELIVERED'
        : queueParam === 'returned'
          ? 'RETURNED'
          : 'ALL';

  const {
    deliveryOrders,
    salesOrders,
    fleet,
    submittingDo,
    handleCreateDo,
    openDeliveryOrderDetail,
    openDeliverOrder,
    openReturnOrder,
  } = useErpWorkspace();

  const [createOpen, setCreateOpen] = useState(false);
  const [createPreset, setCreatePreset] = useState<{
    soId: string;
    seq: number;
  } | null>(null);

  return (
    <RouteResourceGate
      title="Delivery Orders"
      requiredModules={['delivery_orders']}
      resources={['deliveryOrders', 'salesOrders', 'fleet', 'invoices']}
    >
      <DeliveryOrderListView
        deliveryOrders={deliveryOrders}
        salesOrders={salesOrders}
        initialQueueTab={initialQueueTab}
        onOpenCreate={() => {
          setCreatePreset(null);
          setCreateOpen(true);
        }}
        onOpenCreateForSo={(soId, seq) => {
          setCreatePreset({ soId, seq });
          setCreateOpen(true);
        }}
        onOpenDetail={(item) => void openDeliveryOrderDetail(item)}
        onOpenDeliver={openDeliverOrder}
        onOpenReturn={openReturnOrder}
      />

      <CreateDeliveryOrderModal
        open={createOpen}
        salesOrders={salesOrders}
        fleet={fleet}
        deliveryOrders={deliveryOrders}
        initialSalesOrderId={createPreset?.soId ?? null}
        initialSequenceNo={createPreset?.seq ?? null}
        submitting={submittingDo}
        onClose={() => {
          setCreateOpen(false);
          setCreatePreset(null);
        }}
        onCreate={async (payload) => {
          await handleCreateDo(payload);
        }}
      />
    </RouteResourceGate>
  );
}

export default function DeliveryOrdersPage() {
  return (
    <Suspense fallback={null}>
      <DeliveryOrdersPageInner />
    </Suspense>
  );
}

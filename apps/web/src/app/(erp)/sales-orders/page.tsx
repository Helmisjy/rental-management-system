'use client';

import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { SalesOrderListView } from '@/components/sales-orders/SalesOrderListView';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function SalesOrdersPage() {
  const {
    salesOrders,
    isModuleMatrixActive,
    goToSalesOrder,
    handleConfirmSalesOrder,
  } = useErpWorkspace();

  return (
    <RouteResourceGate
      title="Sales Orders"
      requiredModules={['sales_orders']}
      resources={['salesOrders']}
    >
      <SalesOrderListView
        salesOrders={salesOrders}
        matrixActive={isModuleMatrixActive('SALES_ORDER')}
        onOpenSheet={(so) => goToSalesOrder(so.id)}
        onConfirm={async (so) => {
          await handleConfirmSalesOrder(so);
        }}
      />
    </RouteResourceGate>
  );
}

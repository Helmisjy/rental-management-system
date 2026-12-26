'use client';

import { BookingCalendarView } from '@/components/booking/BookingCalendarView';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function BookingsPage() {
  const {
    fleet,
    categories,
    allocations,
    deliveryOrders,
    handleCreateAllocation,
    handleReleaseAllocation,
  } = useErpWorkspace();

  return (
    <RouteResourceGate
      title="Booking Calendar"
      requiredModules={['bookings']}
      resources={['fleet', 'categories', 'deliveryOrders', 'allocations']}
    >
      <BookingCalendarView
        fleet={fleet}
        categories={categories}
        allocations={allocations}
        deliveryOrders={deliveryOrders}
        onCreateAllocation={async (payload) => {
          await handleCreateAllocation(payload);
        }}
        onReleaseAllocation={handleReleaseAllocation}
      />
    </RouteResourceGate>
  );
}

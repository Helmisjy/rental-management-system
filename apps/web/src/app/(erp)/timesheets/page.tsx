'use client';

import { useState } from 'react';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { GenerateTimesheetModal } from '@/components/timesheets/GenerateTimesheetModal';
import { TimesheetListView } from '@/components/timesheets/TimesheetListView';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function TimesheetsPage() {
  const {
    timesheets,
    deliveryOrders,
    submittingTs,
    goToTimesheet,
    handleGenerateTimesheet,
    handleDeleteTimesheet,
  } = useErpWorkspace();

  const [generateOpen, setGenerateOpen] = useState(false);

  return (
    <RouteResourceGate
      title="Timesheets"
      requiredModules={['timesheets']}
      resources={['timesheets', 'deliveryOrders', 'salesOrders']}
    >
      <TimesheetListView
        timesheets={timesheets}
        deliveryOrders={deliveryOrders}
        onOpenGenerate={() => setGenerateOpen(true)}
        onOpenSheet={(ts) => goToTimesheet(ts.id)}
        onDelete={(ts) => void handleDeleteTimesheet(ts)}
      />

      <GenerateTimesheetModal
        open={generateOpen}
        deliveryOrders={deliveryOrders}
        submitting={submittingTs}
        onClose={() => setGenerateOpen(false)}
        onGenerate={async (payload) => {
          await handleGenerateTimesheet(payload);
        }}
      />
    </RouteResourceGate>
  );
}

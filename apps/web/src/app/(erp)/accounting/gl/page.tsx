'use client';

import { AccountingJournalView } from '@/components/accounting/AccountingJournalView';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export default function AccountingGlPage() {
  const { journals, coas, accountingPeriods, handleTogglePeriod } =
    useErpWorkspace();

  return (
    <RouteResourceGate
      title="Accounting & General Ledger"
      requiredModules={['accounting']}
      resources={['journals', 'coas', 'accountingPeriods']}
    >
      <AccountingJournalView
        journals={journals}
        coas={coas}
        periods={accountingPeriods}
        onTogglePeriod={handleTogglePeriod}
      />
    </RouteResourceGate>
  );
}

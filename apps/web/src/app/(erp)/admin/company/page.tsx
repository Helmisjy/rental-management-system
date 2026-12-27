'use client';

import { CompanySettingsView } from '@/components/admin/CompanySettingsView';
import { RouteResourceGate } from '@/components/layout/RouteResourceGate';

export default function AdminCompanySettingsPage() {
  return (
    <RouteResourceGate
      title="Company Settings"
      requiredModules={['roles']}
      resources={[]}
    >
      <CompanySettingsView />
    </RouteResourceGate>
  );
}

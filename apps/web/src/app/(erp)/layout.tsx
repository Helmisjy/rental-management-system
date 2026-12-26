import type { ReactNode } from 'react';
import { AuthGate } from '@/components/auth/AuthGate';
import { ErpShell } from '@/components/layout/ErpShell';

export default function ErpLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      <ErpShell>{children}</ErpShell>
    </AuthGate>
  );
}

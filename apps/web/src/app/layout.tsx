import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import { AuthProvider } from '@/lib/auth/auth-context';
import { CompanySettingsProvider } from '@/lib/company/company-settings-context';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'ApexFleet RMS — Executive & Equipment Master 360°',
  description:
    'Centralized Heavy Equipment Rental Management System — Enterprise Light UI',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={inter.variable}>
      <body className="font-sans antialiased selection:bg-slate-200 selection:text-slate-900">
        <CompanySettingsProvider>
          <AuthProvider>
            <I18nProvider>{children}</I18nProvider>
          </AuthProvider>
        </CompanySettingsProvider>
      </body>
    </html>
  );
}

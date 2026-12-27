'use client';

import {
  DEFAULT_QUOTATION_CONDITION_TEMPLATE,
  DEFAULT_QUOTATION_RESPONSIBILITIES,
  type CompanySettingsDto,
} from '@apexfleet/shared-types';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  fetchCompanySettings,
  getCompanyFaviconUrl,
  getCompanyLogoUrl,
} from '@/lib/api/company.api';
import {
  DEFAULT_COMPANY_PROFILE,
  type CompanyProfileConfig,
} from '@/lib/constants/company-profile';

const FALLBACK_SETTINGS: CompanySettingsDto = {
  id: 'default',
  companyName: DEFAULT_COMPANY_PROFILE.legalName,
  shortName: 'ApexFleet RMS',
  tagline: DEFAULT_COMPANY_PROFILE.tagline,
  npwp: DEFAULT_COMPANY_PROFILE.npwp,
  addressLine1: DEFAULT_COMPANY_PROFILE.addressLine1,
  addressLine2: DEFAULT_COMPANY_PROFILE.addressLine2,
  city: DEFAULT_COMPANY_PROFILE.city,
  phone: DEFAULT_COMPANY_PROFILE.phone,
  email: DEFAULT_COMPANY_PROFILE.email,
  website: DEFAULT_COMPANY_PROFILE.website,
  defaultSignatoryName: DEFAULT_COMPANY_PROFILE.defaultSignatoryName,
  defaultSignatoryTitle: DEFAULT_COMPANY_PROFILE.defaultSignatoryTitle,
  bankAccounts: DEFAULT_COMPANY_PROFILE.bankAccounts,
  responsibilityTemplates: DEFAULT_QUOTATION_RESPONSIBILITIES,
  conditionTemplate: DEFAULT_QUOTATION_CONDITION_TEMPLATE,
  hasLogo: false,
  logoVersion: 0,
  hasFavicon: false,
  faviconVersion: 0,
  updatedAt: new Date(0).toISOString(),
};

interface CompanySettingsContextValue {
  settings: CompanySettingsDto;
  companyProfile: CompanyProfileConfig;
  logoUrl: string | null;
  faviconUrl: string | null;
  loading: boolean;
  setSettings: (next: CompanySettingsDto) => void;
  refreshSettings: () => Promise<void>;
}

const CompanySettingsContext =
  createContext<CompanySettingsContextValue | null>(null);

export function CompanySettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] =
    useState<CompanySettingsDto>(FALLBACK_SETTINGS);
  const [loading, setLoading] = useState(true);

  const refreshSettings = useCallback(async () => {
    try {
      const data = await fetchCompanySettings();
      setSettings(data);
    } catch {
      // Fallback safely to defaults if API is momentarily unavailable
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSettings();
  }, [refreshSettings]);

  const logoUrl = useMemo(() => getCompanyLogoUrl(settings), [settings]);
  const faviconUrl = useMemo(() => getCompanyFaviconUrl(settings), [settings]);

  // Dynamically update browser tab title & favicon whenever Company Settings change
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const brand = settings.shortName || settings.companyName || 'ApexFleet RMS';
    if (!document.body.classList.contains('printing-document')) {
      document.title = `${brand} — Heavy Equipment Rental ERP`;
    }

    if (faviconUrl) {
      let iconLink = document.querySelector<HTMLLinkElement>(
        "link[rel='icon'][data-dynamic-company='true']",
      );
      if (!iconLink) {
        iconLink = document.createElement('link');
        iconLink.rel = 'icon';
        iconLink.setAttribute('data-dynamic-company', 'true');
        document.head.appendChild(iconLink);
      }
      iconLink.href = faviconUrl;
    } else {
      const existing = document.querySelector(
        "link[rel='icon'][data-dynamic-company='true']",
      );
      if (existing) existing.remove();
    }
  }, [settings.shortName, settings.companyName, faviconUrl]);

  const companyProfile = useMemo<CompanyProfileConfig>(
    () => ({
      legalName: settings.companyName,
      shortName: settings.shortName,
      tagline: settings.tagline,
      addressLine1: settings.addressLine1,
      addressLine2: settings.addressLine2,
      city: settings.city,
      npwp: settings.npwp,
      phone: settings.phone,
      email: settings.email,
      website: settings.website,
      defaultSignatoryName: settings.defaultSignatoryName,
      defaultSignatoryTitle: settings.defaultSignatoryTitle,
      bankAccounts: settings.bankAccounts,
      logoUrl,
    }),
    [settings, logoUrl],
  );

  const value = useMemo<CompanySettingsContextValue>(
    () => ({
      settings,
      companyProfile,
      logoUrl,
      faviconUrl,
      loading,
      setSettings,
      refreshSettings,
    }),
    [settings, companyProfile, logoUrl, faviconUrl, loading, refreshSettings],
  );

  return (
    <CompanySettingsContext.Provider value={value}>
      {children}
    </CompanySettingsContext.Provider>
  );
}

export function useCompanySettings(): CompanySettingsContextValue {
  const ctx = useContext(CompanySettingsContext);
  if (!ctx) {
    throw new Error(
      'useCompanySettings must be used inside <CompanySettingsProvider>.',
    );
  }
  return ctx;
}

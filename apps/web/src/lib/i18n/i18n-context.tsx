'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import {
  SUPPORTED_LOCALES,
  TRANSLATIONS_MAP,
  translateStatus,
  type AppLocale,
  type TranslationKey,
} from '@/lib/i18n/translations';

const GUEST_STORAGE_KEY = 'apexfleet_locale_guest';

function getStorageKeyForUser(userId?: string | null): string {
  return userId ? `apexfleet_locale_${userId}` : GUEST_STORAGE_KEY;
}

function readStoredLocale(storageKey: string): AppLocale {
  if (typeof window === 'undefined') return 'id';
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw && (SUPPORTED_LOCALES as readonly string[]).includes(raw)) {
      return raw as AppLocale;
    }
  } catch {
    // Ignore storage quota/privacy mode errors
  }
  return 'id';
}

interface I18nContextValue {
  locale: AppLocale;
  setLocale: (next: AppLocale) => void;
  t: (key: TranslationKey) => string;
  tStatus: (status: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const storageKey = getStorageKeyForUser(user?.id);
  const [locale, setLocaleState] = useState<AppLocale>('id');

  // Load current_user's own isolated locale preference whenever active user changes
  useEffect(() => {
    const resolved = readStoredLocale(storageKey);
    setLocaleState(resolved);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = resolved;
    }
  }, [storageKey]);

  const setLocale = useCallback(
    (next: AppLocale) => {
      setLocaleState(next);
      if (typeof document !== 'undefined') {
        document.documentElement.lang = next;
      }
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(storageKey, next);
        } catch {
          // Non-fatal
        }
      }
    },
    [storageKey],
  );

  const t = useCallback(
    (key: TranslationKey): string =>
      TRANSLATIONS_MAP[locale][key] ?? TRANSLATIONS_MAP.id[key] ?? key,
    [locale],
  );

  const tStatus = useCallback(
    (status: string): string => translateStatus(locale, status),
    [locale],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      t,
      tStatus,
    }),
    [locale, setLocale, t, tStatus],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside <I18nProvider>.');
  }
  return ctx;
}

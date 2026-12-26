import type {
  EquipmentCategory,
  EquipmentStatus,
  RoiDecisionSignal,
} from '@apexfleet/shared-types';

export const CATEGORY_PHOTOS: Record<EquipmentCategory, string> = {
  Excavator:
    'https://images.unsplash.com/photo-1580901368919-7738efb0f87e?auto=format&fit=crop&w=600&q=80',
  Bulldozer:
    'https://images.unsplash.com/photo-1578319439584-104c94d37305?auto=format&fit=crop&w=600&q=80',
  'Mobile Crane':
    'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=600&q=80',
  'Wheel Loader':
    'https://images.unsplash.com/photo-1566041510639-8d95a2490bfb?auto=format&fit=crop&w=600&q=80',
  'Dump Truck':
    'https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=600&q=80',
  'Vibratory Roller':
    'https://images.unsplash.com/photo-1541888946425-d04c00534491?auto=format&fit=crop&w=600&q=80',
};

export function getCategoryPhotoUrl(category: EquipmentCategory): string {
  return CATEGORY_PHOTOS[category] ?? CATEGORY_PHOTOS.Excavator;
}

export function getFallbackImageUrl(category: string): string {
  return `https://placehold.co/320x320/E2E8F0/475569?text=${encodeURIComponent(category || 'Equipment')}`;
}

export function formatUsd(val: number): string {
  const sign = val < 0 ? '-' : '';
  return `${sign}$${Math.abs(Math.round(val)).toLocaleString('en-US')}`;
}

export function formatUsdK(val: number): string {
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(val);
  if (abs >= 1000) {
    return `${sign}$${(abs / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return `${sign}$${Math.round(abs)}`;
}

export function getStatusBadgeStyle(status: EquipmentStatus): {
  pillClass: string;
  dotClass: string;
  label: string;
} {
  if (status === 'ON_RENTAL') {
    return {
      pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dotClass: 'bg-emerald-500',
      label: 'ON RENTAL',
    };
  }
  if (status === 'AVAILABLE') {
    return {
      pillClass: 'bg-sky-50 text-sky-700 border-sky-200',
      dotClass: 'bg-sky-500',
      label: 'AVAILABLE',
    };
  }
  return {
    pillClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
    label: 'UNDER REPAIR',
  };
}

export function getDaysUntilSiaExpiry(
  siaExpiryIso: string,
  referenceDate: Date = new Date(),
): number {
  const expiryDate = new Date(`${siaExpiryIso.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(expiryDate.getTime())) {
    return -1;
  }
  const refUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate(),
  );
  return Math.ceil((expiryDate.getTime() - refUtc) / (1000 * 60 * 60 * 24));
}

export function getRoiSignalClass(signal: RoiDecisionSignal): string {
  if (signal === 'BUY MORE') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (signal === 'KEEP') {
    return 'bg-sky-50 text-sky-700 border-sky-200';
  }
  return 'bg-rose-50 text-rose-700 border-rose-200';
}

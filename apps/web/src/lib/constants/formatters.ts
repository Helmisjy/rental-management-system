const DISPLAY_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Formats a numeric amount into Indonesian Rupiah (IDR), e.g. "Rp 85.000.000".
 */
export function formatIdr(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  const sign = safe < 0 ? '-' : '';
  return `${sign}Rp ${Math.abs(safe).toLocaleString('id-ID')}`;
}

/**
 * Formats an ISO date string (YYYY-MM-DD or full ISO timestamp) into "01 Jan 2027".
 * Returns fallback (default "-") when empty or invalid.
 */
export function formatDisplayDate(
  value: string | null | undefined,
  fallback = '-',
): string {
  if (!value) return fallback;
  const iso = value.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return value;
  const [y, m, d] = iso.split('-');
  const monthLabel = DISPLAY_MONTHS[Number(m) - 1];
  if (!monthLabel) return value;
  return `${d} ${monthLabel} ${y}`;
}

const ID_UNITS = [
  '',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
  'Sepuluh',
  'Sebelas',
];

function convertBelowThousand(n: number): string {
  if (n === 0) return '';
  if (n < 12) return ID_UNITS[n];
  if (n < 20) return `${ID_UNITS[n - 10]} Belas`;
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const rem = n % 10;
    return `${ID_UNITS[tens]} Puluh${rem > 0 ? ` ${convertBelowThousand(rem)}` : ''}`;
  }
  if (n < 200) {
    const rem = n - 100;
    return `Seratus${rem > 0 ? ` ${convertBelowThousand(rem)}` : ''}`;
  }
  const hundreds = Math.floor(n / 100);
  const rem = n % 100;
  return `${ID_UNITS[hundreds]} Ratus${rem > 0 ? ` ${convertBelowThousand(rem)}` : ''}`;
}

function convertIntegerToIndonesianWords(n: number): string {
  if (n === 0) return 'Nol';
  if (n < 1000) return convertBelowThousand(n);
  if (n < 2000) {
    const rem = n - 1000;
    return `Seribu${rem > 0 ? ` ${convertBelowThousand(rem)}` : ''}`;
  }
  if (n < 1_000_000) {
    const thousands = Math.floor(n / 1000);
    const rem = n % 1000;
    return `${convertBelowThousand(thousands)} Ribu${rem > 0 ? ` ${convertBelowThousand(rem)}` : ''}`;
  }
  if (n < 1_000_000_000) {
    const millions = Math.floor(n / 1_000_000);
    const rem = n % 1_000_000;
    return `${convertIntegerToIndonesianWords(millions)} Juta${rem > 0 ? ` ${convertIntegerToIndonesianWords(rem)}` : ''}`;
  }
  if (n < 1_000_000_000_000) {
    const billions = Math.floor(n / 1_000_000_000);
    const rem = n % 1_000_000_000;
    return `${convertIntegerToIndonesianWords(billions)} Miliar${rem > 0 ? ` ${convertIntegerToIndonesianWords(rem)}` : ''}`;
  }
  const trillions = Math.floor(n / 1_000_000_000_000);
  const rem = n % 1_000_000_000_000;
  return `${convertIntegerToIndonesianWords(trillions)} Triliun${rem > 0 ? ` ${convertIntegerToIndonesianWords(rem)}` : ''}`;
}

/**
 * Converts a Rupiah amount into Indonesian Terbilang text,
 * e.g. 27195555 -> "Dua Puluh Tujuh Juta Seratus Sembilan Puluh Lima Ribu Lima Ratus Lima Puluh Lima Rupiah".
 */
export function numberToIndonesianWords(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(Math.abs(amount)) : 0;
  const prefix = amount < 0 ? 'Minus ' : '';
  return `${prefix}${convertIntegerToIndonesianWords(safe)} Rupiah`;
}

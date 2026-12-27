export interface CompanyBankAccount {
  id: string;
  bankName: string;
  branch: string;
  accountNumber: string;
  accountHolder: string;
  currency: 'IDR' | 'USD';
}

export interface CompanyProfileConfig {
  legalName: string;
  shortName?: string;
  tagline: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  npwp: string;
  phone: string;
  email: string;
  website: string;
  defaultSignatoryName: string;
  defaultSignatoryTitle: string;
  bankAccounts: CompanyBankAccount[];
  logoUrl?: string | null;
}

/**
 * Centralized company letterhead, bank transfer, and signatory defaults.
 * Designed as a single source of truth so a future Company Settings module
 * can replace this object from API without touching any Print Out component.
 */
export const DEFAULT_COMPANY_PROFILE: CompanyProfileConfig = {
  legalName: 'PT APEXFLEET HEAVY EQUIPMENT',
  tagline: 'Heavy Equipment Rental, Crane & Industrial Fleet Solutions',
  addressLine1: 'Jl. Jend. Sudirman Kav. 52–53, SCBD Lot 18',
  addressLine2: 'Kebayoran Baru, Jakarta Selatan 12190, Indonesia',
  city: 'Jakarta',
  npwp: '01.842.591.7-012.000',
  phone: '+62 21 5150 8890',
  email: 'billing@apexfleet.co.id',
  website: 'www.apexfleet.co.id',
  defaultSignatoryName: 'Alex Morgan',
  defaultSignatoryTitle: 'Finance Controller',
  bankAccounts: [
    {
      id: 'bca-idr',
      bankName: 'Bank Central Asia (BCA)',
      branch: 'KCU Sudirman, Jakarta',
      accountNumber: '542-088-9910',
      accountHolder: 'PT APEXFLEET HEAVY EQUIPMENT',
      currency: 'IDR',
    },
    {
      id: 'mandiri-idr',
      bankName: 'Bank Mandiri (Persero) Tbk',
      branch: 'KC Jakarta SCBD',
      accountNumber: '102-00-0991827-4',
      accountHolder: 'PT APEXFLEET HEAVY EQUIPMENT',
      currency: 'IDR',
    },
  ],
};

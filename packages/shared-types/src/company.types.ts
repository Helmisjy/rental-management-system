import type { QuotationResponsibilityDto } from './quotation.types';

export interface CompanyBankAccountDto {
  id: string;
  bankName: string;
  branch: string;
  accountNumber: string;
  accountHolder: string;
  currency: 'IDR' | 'USD';
}

export const DEFAULT_QUOTATION_CONDITION_TEMPLATE = `A. Operation
a. Maintenance, spare-parts, and lubricants will be provided by {{company}}. Function of helper shall be limited to assisting operator for equipment daily maintenance and shall not be responsible for lashing work.
b. Equipment shall be used in normal utility (following manufacturer operation manual). {{company}} operators are trained to operate up to 80% of the manufacturer load chart (20% safety ratio). Client must inform and discuss in detail with {{company}} in case Client requests to use crane more than 80% of the manufacturer load chart.
c. Preparation and judgement of ground and wind condition shall be responsible by Client. However, {{company}} operator will stop the work in case wind condition is more than 10 m/s.
d. Necessary permit for equipment and manpower to work at Client site and site security shall be arranged by Client.
e. In case equipment damage/breakdown occurred, {{company}} will not be responsible for consequential damage such as opportunity loss cost caused by project delay.

B. Working Time, Overtime & Timesheet
a. Standard working day excludes Sunday and Lebaran Holiday, and includes other national holidays. Standard service day is recognized from the date of unloading until the date of loading at project site.
b. Working time other than standard working hours shall be considered as Overtime (OT). Minimum charge applies per agreed contract UoM.
c. Working time shall be recorded on official timesheet issued by {{company}} and confirmed by Client site representative.

C. Insurance
a. All-risk insurance for the equipment provided by {{company}} shall be covered by {{company}}.
b. All-risk insurance for Client's equipment/materials, construction activity, and third-party liability shall be covered by Client.
c. Inland transportation insurance during mobilization/demobilization shall be arranged as agreed in Responsibility Matrix.

D. Payment & Others
a. Prices exclude VAT (PPN 11%) and include Withholding Tax (PPh Pasal 23 — 2%) subject to Indonesian tax regulations.
b. If Client requires additional internal documentation (e.g. Berita Acara), the process shall be completed within 7 (seven) calendar days after end of monthly service; otherwise {{company}} reserves the right to issue official invoice based on signed quotation/PO.
c. {{company}} reserves the right to suspend operation or apply late payment penalty in case Client fails to execute invoice payment within the agreed payment term.`;

export function resolveConditionTemplate(
  template: string | null | undefined,
  companyShortName: string,
): string {
  const raw = template ?? '';
  if (!raw) return '';
  const safeName = companyShortName.trim() || 'Company';
  return raw.replace(/\{\{\s*company\s*\}\}/gi, safeName);
}

export interface CompanySettingsDto {
  id: string;
  companyName: string;
  shortName: string;
  tagline: string;
  npwp: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  phone: string;
  email: string;
  website: string;
  defaultSignatoryName: string;
  defaultSignatoryTitle: string;
  bankAccounts: CompanyBankAccountDto[];
  responsibilityTemplates: QuotationResponsibilityDto[];
  conditionTemplate: string;
  hasLogo: boolean;
  logoVersion: number;
  hasFavicon: boolean;
  faviconVersion: number;
  updatedAt: string;
}

export interface UpdateCompanySettingsPayload {
  companyName?: string;
  shortName?: string;
  tagline?: string;
  npwp?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  phone?: string;
  email?: string;
  website?: string;
  defaultSignatoryName?: string;
  defaultSignatoryTitle?: string;
  bankAccounts?: CompanyBankAccountDto[];
  responsibilityTemplates?: QuotationResponsibilityDto[];
  conditionTemplate?: string;
}

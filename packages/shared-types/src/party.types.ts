export const PARTY_TYPES = ['CUSTOMER', 'VENDOR', 'BOTH'] as const;
export type PartyType = (typeof PARTY_TYPES)[number];

export const CREDIT_TIERS = [
  'TIER_A_EXCELLENT',
  'TIER_B_GOOD',
  'TIER_C_WATCHLIST',
  'CREDIT_HOLD',
] as const;
export type CreditTier = (typeof CREDIT_TIERS)[number];

export interface PartyDto {
  id: string;
  code: string;
  name: string;
  partyType: PartyType;
  npwp: string;
  picName: string;
  email: string;
  phone: string;
  address: string;
  paymentTermsDays: number;
  creditLimit: number;
  creditTier: CreditTier;
  paymentScore: number;
  avgPaymentDelayDays: number;
  creditHold: boolean;
  vendorSpecializations: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreatePartyPayload {
  code: string;
  name: string;
  partyType: PartyType;
  npwp?: string;
  picName?: string;
  email?: string;
  phone?: string;
  address?: string;
  paymentTermsDays?: number;
  creditLimit?: number;
  creditTier?: CreditTier;
  paymentScore?: number;
  creditHold?: boolean;
  vendorSpecializations?: string[];
}

export interface UpdatePartyPayload {
  code?: string;
  name?: string;
  partyType?: PartyType;
  npwp?: string;
  picName?: string;
  email?: string;
  phone?: string;
  address?: string;
  paymentTermsDays?: number;
  creditLimit?: number;
  creditTier?: CreditTier;
  paymentScore?: number;
  creditHold?: boolean;
  vendorSpecializations?: string[];
}

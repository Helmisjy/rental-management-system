export const PRODUCT_ROLES = [
  'EQUIPMENT_RENTAL',
  'EQUIPMENT_OT',
  'OPERATOR_RATE',
  'OPERATOR_OT',
  'MOB_DEMOB',
  'ADDITIONAL_CHARGE',
] as const;
export type ProductRole = (typeof PRODUCT_ROLES)[number];

export interface ProductDto {
  id: string;
  code: string;
  name: string;
  productRole: ProductRole;
  defaultUomId: string | null;
  defaultUomCode: string | null;
  defaultUomName: string | null;
  incomeAccountCode: string;
  incomeAccountName: string;
  isPpnApplicable: boolean;
  isPph23Object: boolean;
  description: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductPayload {
  code: string;
  name: string;
  productRole: ProductRole;
  defaultUomId?: string | null;
  incomeAccountCode: string;
  incomeAccountName: string;
  isPpnApplicable?: boolean;
  isPph23Object?: boolean;
  description?: string;
  isActive?: boolean;
}

export interface UpdateProductPayload {
  code?: string;
  name?: string;
  productRole?: ProductRole;
  defaultUomId?: string | null;
  incomeAccountCode?: string;
  incomeAccountName?: string;
  isPpnApplicable?: boolean;
  isPph23Object?: boolean;
  description?: string;
  isActive?: boolean;
}

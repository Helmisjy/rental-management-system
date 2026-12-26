import { PRODUCT_ROLES, type ProductRole } from '@apexfleet/shared-types';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateProductDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsIn(PRODUCT_ROLES)
  productRole!: ProductRole;

  @IsOptional()
  @IsString()
  defaultUomId?: string | null;

  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  incomeAccountCode!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  incomeAccountName!: string;

  @IsOptional()
  @IsBoolean()
  isPpnApplicable?: boolean;

  @IsOptional()
  @IsBoolean()
  isPph23Object?: boolean;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateProductDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsIn(PRODUCT_ROLES)
  productRole?: ProductRole;

  @IsOptional()
  @IsString()
  defaultUomId?: string | null;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  incomeAccountCode?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  incomeAccountName?: string;

  @IsOptional()
  @IsBoolean()
  isPpnApplicable?: boolean;

  @IsOptional()
  @IsBoolean()
  isPph23Object?: boolean;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

import {
  CHARGE_RULES,
  UOM_BILLING_BASES,
  type ChargeRule,
  type UomBillingBasis,
} from '@apexfleet/shared-types';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateUomDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @IsIn(UOM_BILLING_BASES)
  billingBasis!: UomBillingBasis;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  hoursMultiplier!: number;

  @IsBoolean()
  requiresTimesheet!: boolean;

  @IsIn(CHARGE_RULES)
  defaultChargeRule!: ChargeRule;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateUomDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsIn(UOM_BILLING_BASES)
  billingBasis?: UomBillingBasis;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  hoursMultiplier?: number;

  @IsOptional()
  @IsBoolean()
  requiresTimesheet?: boolean;

  @IsOptional()
  @IsIn(CHARGE_RULES)
  defaultChargeRule?: ChargeRule;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

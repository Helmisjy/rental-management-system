import { BILLING_UOMS, type BillingUom } from '@apexfleet/shared-types';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateReferenceRateDto {
  @IsString()
  @IsNotEmpty()
  categoryId!: string;

  @IsIn(BILLING_UOMS)
  uom!: BillingUom;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  standardHoursPerMonth?: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  baseRate!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  overtimeRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  standbyRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  mobDemobFee?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateReferenceRateDto {
  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsIn(BILLING_UOMS)
  uom?: BillingUom;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  standardHoursPerMonth?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  baseRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  overtimeRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  standbyRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  mobDemobFee?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

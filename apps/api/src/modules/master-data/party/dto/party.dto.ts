import {
  CREDIT_TIERS,
  PARTY_TYPES,
  type CreditTier,
  type PartyType,
} from '@apexfleet/shared-types';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreatePartyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name!: string;

  @IsIn(PARTY_TYPES)
  partyType!: PartyType;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  npwp?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  picName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  paymentTermsDays?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  creditLimit?: number;

  @IsOptional()
  @IsIn(CREDIT_TIERS)
  creditTier?: CreditTier;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  paymentScore?: number;

  @IsOptional()
  @IsBoolean()
  creditHold?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  vendorSpecializations?: string[];
}

export class UpdatePartyDto {
  @IsOptional()
  @IsString()
  @MaxLength(32)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsIn(PARTY_TYPES)
  partyType?: PartyType;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  npwp?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  picName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  paymentTermsDays?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  creditLimit?: number;

  @IsOptional()
  @IsIn(CREDIT_TIERS)
  creditTier?: CreditTier;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  paymentScore?: number;

  @IsOptional()
  @IsBoolean()
  creditHold?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  vendorSpecializations?: string[];
}

export class QueryPartyDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  partyType?: string;
}

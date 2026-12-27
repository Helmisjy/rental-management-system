import type {
  CompanyBankAccountDto,
  QuotationResponsibilityDto,
} from '@apexfleet/shared-types';
import {
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateCompanySettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(180)
  companyName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  shortName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  tagline?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  npwp?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressLine1?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressLine2?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  website?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  defaultSignatoryName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  defaultSignatoryTitle?: string;

  @IsOptional()
  @IsArray()
  bankAccounts?: CompanyBankAccountDto[];

  @IsOptional()
  @IsArray()
  responsibilityTemplates?: QuotationResponsibilityDto[];

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  conditionTemplate?: string;
}

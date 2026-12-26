import {
  BILLING_UOMS,
  CHARGE_RULES,
  CHARGE_TYPES,
  RENTAL_SCHEMES,
  type BillingUom,
  type ChargeRule,
  type ChargeType,
  type QuotationEquipmentPeriodDto,
  type QuotationResponsibilityDto,
  type RentalScheme,
} from '@apexfleet/shared-types';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class QuotationChargeDtoInput {
  @IsIn(CHARGE_TYPES)
  chargeType!: ChargeType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  description!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  unitLabel?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitRate!: number;
}

export class QuotationItemDtoInput {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sequenceNo?: number;

  @IsOptional()
  @IsString()
  productId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  productLabel?: string;

  @IsString()
  @IsNotEmpty()
  categoryId!: string;

  @IsOptional()
  @IsString()
  equipmentId?: string | null;

  @IsIn(BILLING_UOMS)
  uom!: BillingUom;

  @IsOptional()
  @IsBoolean()
  requiresTimesheet?: boolean;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantity!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  duration!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  refHoursPerMonth?: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitRate!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  overtimeRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  mobDemobFee?: number;
}

export class CreateQuotationDto {
  @IsString()
  @IsNotEmpty()
  customerId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  picName?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  projectName!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  siteLocation!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  salesOrderRef?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  pricelistLabel?: string;

  @IsOptional()
  @IsDateString()
  quotationDate?: string;

  @IsDateString()
  validUntil!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  paymentTerm?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  workingType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  budgetHours?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  budgetAmount?: number;

  @IsIn(RENTAL_SCHEMES)
  rentalScheme!: RentalScheme;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  discountAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  ppnRate?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsArray()
  equipmentPeriods?: QuotationEquipmentPeriodDto[];

  @IsOptional()
  @IsArray()
  responsibilities?: QuotationResponsibilityDto[];

  @IsOptional()
  @IsString()
  uomId?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  rateMultiplier?: number;

  @IsOptional()
  @IsIn(CHARGE_RULES)
  chargeRule?: ChargeRule;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(24)
  workHoursMorning?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(24)
  workHoursAfternoon?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(24)
  workHoursEvening?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(24)
  minWorkingHours?: number;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  startWorkingTime?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  endWorkingTime?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  equipmentRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  equipmentOtRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  operatorRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  operatorOtRate?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => QuotationItemDtoInput)
  items!: QuotationItemDtoInput[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuotationChargeDtoInput)
  charges?: QuotationChargeDtoInput[];
}

export class UpdateQuotationDto {
  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  picName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  projectName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  siteLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  salesOrderRef?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  pricelistLabel?: string;

  @IsOptional()
  @IsDateString()
  quotationDate?: string;

  @IsOptional()
  @IsDateString()
  validUntil?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  paymentTerm?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  workingType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  budgetHours?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  budgetAmount?: number;

  @IsOptional()
  @IsIn(RENTAL_SCHEMES)
  rentalScheme?: RentalScheme;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  discountAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  ppnRate?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsArray()
  equipmentPeriods?: QuotationEquipmentPeriodDto[];

  @IsOptional()
  @IsArray()
  responsibilities?: QuotationResponsibilityDto[];

  @IsOptional()
  @IsString()
  uomId?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  rateMultiplier?: number;

  @IsOptional()
  @IsIn(CHARGE_RULES)
  chargeRule?: ChargeRule;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(24)
  workHoursMorning?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(24)
  workHoursAfternoon?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(24)
  workHoursEvening?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(24)
  minWorkingHours?: number;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  startWorkingTime?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  endWorkingTime?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  equipmentRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  equipmentOtRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  operatorRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  operatorOtRate?: number;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => QuotationItemDtoInput)
  items?: QuotationItemDtoInput[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuotationChargeDtoInput)
  charges?: QuotationChargeDtoInput[];
}

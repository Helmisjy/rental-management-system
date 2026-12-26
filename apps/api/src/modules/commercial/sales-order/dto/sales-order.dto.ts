import {
  CHARGE_RULES,
  RENTAL_SCHEMES,
  type ChargeRule,
  type QuotationEquipmentPeriodDto,
  type QuotationResponsibilityDto,
  type RentalScheme,
} from '@apexfleet/shared-types';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  QuotationChargeDtoInput,
  QuotationItemDtoInput,
} from '../../quotation/dto/quotation.dto';

export class UpdateSalesOrderDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  picName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  customerPoNo?: string;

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
  @MaxLength(80)
  pricelistLabel?: string;

  @IsOptional()
  @IsDateString()
  orderDate?: string;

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

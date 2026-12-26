import {
  RETURN_CONDITIONS,
  type ReturnCondition,
} from '@apexfleet/shared-types';
import { Type } from 'class-transformer';
import {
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
} from 'class-validator';

export class CreateDeliveryOrderDto {
  @IsString()
  @IsNotEmpty()
  salesOrderId!: string;

  @IsString()
  @IsNotEmpty()
  equipmentId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  sequenceNo!: number;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  orderedEquipment?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  sourceLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  siteLocation?: string;

  @IsOptional()
  @IsDateString()
  deliveryDate?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  riggerCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  helperCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  steelPlateCount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  driverName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  operatorName?: string;

  @IsOptional()
  @IsBoolean()
  chargeMobOnDelivery?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  mobSplitPct?: number;

  @IsOptional()
  @IsBoolean()
  chargeDemobOnReturn?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  demobSplitPct?: number;
}

export class DeliverOrderDto {
  @IsDateString()
  deliveryDate!: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  sourceLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  siteLocation?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  riggerCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  helperCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  steelPlateCount?: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  hmStart!: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  bastOutNo!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  driverName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  operatorName?: string;

  @IsBoolean()
  chargeMobOnDelivery!: boolean;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  mobSplitPct!: number;

  @IsBoolean()
  chargeDemobOnReturn!: boolean;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  demobSplitPct!: number;
}

export class ReturnOrderDto {
  @IsDateString()
  returnDate!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  hmEnd!: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  bastInNo!: string;

  @IsIn(RETURN_CONDITIONS)
  returnCondition!: ReturnCondition;

  @IsOptional()
  @IsString()
  returnNotes?: string;

  @IsBoolean()
  chargeDemobOnReturn!: boolean;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  demobSplitPct!: number;
}

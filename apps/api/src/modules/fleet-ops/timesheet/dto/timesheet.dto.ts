import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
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

export class GenerateTimesheetDto {
  @IsString()
  @IsNotEmpty()
  deliveryOrderId!: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsOptional()
  @IsBoolean()
  autoFillWeekdays?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  operatorName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  employeeTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  timesheetRef?: string;
}

export class TimesheetDailyLineDtoInput {
  @IsDateString()
  workDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  dailySlipRef?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(24)
  morningHours!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(24)
  afternoonHours!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(24)
  eveningHours!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(24)
  overtimeHours!: number;
}

export class UpdateTimesheetDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  operatorName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  employeeTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  timesheetRef?: string;

  @IsOptional()
  @IsBoolean()
  mobDemobChecked?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  collectedDailyCount?: number;

  @IsOptional()
  @IsBoolean()
  poSubmitted?: boolean;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TimesheetDailyLineDtoInput)
  lines?: TimesheetDailyLineDtoInput[];
}

export class ExtendTimesheetDto {
  @IsDateString()
  newEndDate!: string;

  @IsOptional()
  @IsBoolean()
  autoFillWeekdays?: boolean;
}

import {
  EQUIPMENT_STATUSES,
  type EquipmentStatus,
} from '@apexfleet/shared-types';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateEquipmentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  model!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  capacity?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  serialNo?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  location!: string;

  @IsOptional()
  @IsIn(EQUIPMENT_STATUSES)
  status?: EquipmentStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  hourMeter?: number;

  @Type(() => Number)
  @IsNumber()
  @Min(1000)
  acquisitionCost!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  repairBudget?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  siaNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  siaIssuer?: string;

  @IsOptional()
  @IsDateString()
  siaExpiry?: string;
}

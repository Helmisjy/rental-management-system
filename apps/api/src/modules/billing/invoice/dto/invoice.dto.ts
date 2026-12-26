import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class DryRentalItemDto {
  @IsString()
  @IsNotEmpty()
  deliveryOrderId!: string;

  @IsDateString()
  periodStart!: string;

  @IsDateString()
  periodEnd!: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amountOverride?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class GenerateInvoiceDto {
  @IsString()
  @IsNotEmpty()
  salesOrderId!: string;

  @IsDateString()
  issueDate!: string;

  @IsDateString()
  dueDate!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  timesheetIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  deliveryOrderIds?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DryRentalItemDto)
  dryRentalItems?: DryRentalItemDto[];

  @IsOptional()
  @IsBoolean()
  includeAdditionalCharges?: boolean;

  @IsOptional()
  @IsString()
  notes?: string;
}

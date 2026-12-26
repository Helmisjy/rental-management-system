import {
  ALLOCATION_TYPES,
  type AllocationType,
} from '@apexfleet/shared-types';
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CheckAvailabilityQueryDto {
  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  capacity?: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;
}

export class CreateAllocationDto {
  @IsString()
  @IsNotEmpty()
  equipmentId!: string;

  @IsOptional()
  @IsString()
  quotationId?: string | null;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  referenceNo!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  customerName!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  projectName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  siteLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  marketingPic?: string;

  @IsIn(ALLOCATION_TYPES)
  allocationType!: AllocationType;

  @IsDateString()
  reservedFrom!: string;

  @IsDateString()
  reservedTo!: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string | null;
}

export class ReleaseAllocationDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  releasedBy?: string;
}

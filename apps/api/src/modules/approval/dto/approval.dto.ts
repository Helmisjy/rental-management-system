import {
  APPROVAL_APPROVER_TYPES,
  APPROVAL_MODULES,
  type ApprovalApproverType,
  type ApprovalModule,
} from '@apexfleet/shared-types';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class SaveApprovalConfigStepDto {
  @IsString()
  @IsNotEmpty({ message: 'Label step wajib diisi.' })
  @MaxLength(120)
  label!: string;

  @IsIn(APPROVAL_APPROVER_TYPES)
  approverType!: ApprovalApproverType;

  @IsOptional()
  @IsString()
  roleId?: string | null;

  @IsOptional()
  @IsString()
  userId?: string | null;
}

export class SaveApprovalConfigDto {
  @IsBoolean()
  isActive!: boolean;

  @IsBoolean()
  allowSelfApproval!: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SaveApprovalConfigStepDto)
  steps!: SaveApprovalConfigStepDto[];
}

export class SubmitApprovalDto {
  @IsIn(APPROVAL_MODULES)
  module!: ApprovalModule;

  @IsString()
  @IsNotEmpty()
  documentId!: string;
}

export class ApproveStepDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;
}

export class RejectStepDto {
  @IsString()
  @IsNotEmpty({ message: 'Alasan penolakan wajib diisi.' })
  @MaxLength(500)
  reason!: string;
}

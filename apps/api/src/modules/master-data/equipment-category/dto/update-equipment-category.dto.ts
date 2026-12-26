import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateEquipmentCategoryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  name?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;
}

import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateEquipmentCategoryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  name!: string;

  @IsString()
  @IsNotEmpty()
  photoUrl!: string;
}

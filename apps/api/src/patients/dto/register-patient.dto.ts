import {
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Gender } from '@prisma/client';

export class RegisterPatientDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  nic?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'dob must be YYYY-MM-DD',
  })
  dob?: string;

  @IsInt()
  @Min(0)
  @Max(130)
  age!: number;

  @IsEnum(Gender)
  gender!: Gender;

  @IsString()
  @MinLength(7)
  @MaxLength(20)
  phone!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(255)
  address!: string;

  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  allergies!: string[];

  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  chronicConditions!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(40)
  clinicPatientCode?: string;
}

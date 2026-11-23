import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  DispenseSource,
  MealTiming,
  PrescriptionFrequency,
} from '@prisma/client';

export class PrescriptionItemDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  medicineName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  genericName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  strength?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  dosage!: string;

  @IsEnum(PrescriptionFrequency)
  frequency!: PrescriptionFrequency;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  customFrequency?: string;

  @IsInt()
  @Min(1)
  @Max(365)
  durationDays!: number;

  @IsEnum(MealTiming)
  mealTiming!: MealTiming;

  @IsEnum(DispenseSource)
  dispenseSource!: DispenseSource;

  @IsInt()
  @Min(1)
  @Max(10000)
  quantityToDispense!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  instructions?: string;
}

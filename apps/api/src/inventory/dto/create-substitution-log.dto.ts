import { IsEnum, IsString, MaxLength, MinLength } from 'class-validator';
import { UserRole } from '@prisma/client';

export class CreateSubstitutionLogDto {
  @IsString()
  @MinLength(1)
  consultationId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  originalMedicine!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  substitutedMedicine!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;

  @IsEnum(UserRole)
  substitutedByRole!: UserRole;
}

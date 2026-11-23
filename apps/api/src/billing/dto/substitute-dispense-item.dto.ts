import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { UserRole } from '@prisma/client';

export class SubstituteDispenseItemDto {
  @IsString()
  @MinLength(1)
  consultationId!: string;

  @IsString()
  @MinLength(1)
  prescriptionItemId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  substitutedMedicineName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  substitutedGenericName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  substitutedStrength?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;

  @IsEnum(UserRole)
  substitutedByRole!: UserRole;
}

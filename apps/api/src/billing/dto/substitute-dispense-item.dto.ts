import {
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { UserRole } from '@prisma/client';

export const DISPENSE_SUBSTITUTE_ACTIONS = [
  'REPLACE_IN_STOCK',
  'MARK_OUTSIDE',
  'REMOVE',
] as const;

export type DispenseSubstituteAction =
  (typeof DISPENSE_SUBSTITUTE_ACTIONS)[number];

export class SubstituteDispenseItemDto {
  @IsString()
  @MinLength(1)
  consultationId!: string;

  @IsString()
  @MinLength(1)
  prescriptionItemId!: string;

  @IsIn(DISPENSE_SUBSTITUTE_ACTIONS)
  action!: DispenseSubstituteAction;

  @ValidateIf((dto: SubstituteDispenseItemDto) => dto.action === 'REPLACE_IN_STOCK')
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  substitutedMedicineName?: string;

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

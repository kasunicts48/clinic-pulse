import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaymentMode, PaymentStatus, UserRole } from '@prisma/client';

export class FinalizeSubstitutionDto {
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

export class FinalizeDispenseAndBillDto {
  @IsString()
  @MinLength(1)
  consultationId!: string;

  @IsNumber()
  @Min(0)
  consultationFee!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  procedureCharges?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  medicineSubtotal?: number;

  @IsEnum(PaymentMode)
  paymentMode!: PaymentMode;

  @IsOptional()
  @IsEnum(PaymentStatus)
  paymentStatus?: PaymentStatus;

  @IsOptional()
  @IsNumber()
  @Min(0)
  paidAmount?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FinalizeSubstitutionDto)
  substitutions?: FinalizeSubstitutionDto[];
}

import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';
import { PaymentMode, PaymentStatus } from '@prisma/client';

export class CreateBillDto {
  @IsString()
  @MinLength(1)
  consultationId!: string;

  @IsString()
  @MinLength(1)
  patientId!: string;

  @IsNumber()
  @Min(0)
  consultationFee!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  procedureCharges?: number;

  @IsNumber()
  @Min(0)
  medicineSubtotal!: number;

  @IsOptional()
  @IsEnum(PaymentStatus)
  paymentStatus?: PaymentStatus;

  @IsEnum(PaymentMode)
  paymentMode!: PaymentMode;

  @IsOptional()
  @IsNumber()
  @Min(0)
  paidAmount?: number;
}

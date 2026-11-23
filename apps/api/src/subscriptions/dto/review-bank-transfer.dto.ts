import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class ReviewBankTransferDto {
  @IsBoolean()
  approve!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reviewNote?: string;
}

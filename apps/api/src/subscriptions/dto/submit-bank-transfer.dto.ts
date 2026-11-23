import {
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class SubmitBankTransferDto {
  @IsString()
  @MinLength(1)
  planCode!: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  bankReference!: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  @MaxLength(500)
  slipUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  payerNote?: string;
}

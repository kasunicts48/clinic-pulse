import { IsOptional, IsString, IsUrl, MinLength } from 'class-validator';

export class CreateCheckoutDto {
  @IsString()
  @MinLength(1)
  planCode!: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  successUrl?: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  cancelUrl?: string;
}

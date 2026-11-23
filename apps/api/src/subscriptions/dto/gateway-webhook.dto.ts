import { IsObject, IsOptional, IsString, MinLength } from 'class-validator';

export class GatewayWebhookDto {
  @IsString()
  @MinLength(1)
  event!: string;

  @IsString()
  @MinLength(1)
  checkoutId!: string;

  @IsOptional()
  @IsString()
  paymentId?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;
}

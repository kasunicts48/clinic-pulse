import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ReceiveStockDto {
  @IsInt()
  @Min(0)
  packsReceived!: number;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  batchNumber?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  expiryDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  unitCostPerLoose?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sellingPricePerLoose?: number;
}

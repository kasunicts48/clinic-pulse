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

export class UpdateInventoryItemDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  genericName?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  brandName?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  strength?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  dosageForm?: string;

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
  @IsInt()
  @Min(0)
  reorderLevelLoose?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  unitCostPerLoose?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sellingPricePerLoose?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  packsToAdd?: number;

  @IsOptional()
  @IsInt()
  looseDelta?: number;
}

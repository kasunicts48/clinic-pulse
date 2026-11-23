import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { InventoryUnit } from '@prisma/client';

export class CreateInventoryItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  genericName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  brandName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(60)
  strength!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(60)
  dosageForm!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(60)
  batchNumber!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  expiryDate!: string;

  @IsEnum(InventoryUnit)
  packUnit!: InventoryUnit;

  @IsEnum(InventoryUnit)
  looseUnit!: InventoryUnit;

  @IsInt()
  @Min(1)
  @Max(100000)
  looseUnitsPerPack!: number;

  @IsInt()
  @Min(0)
  reorderLevelLoose!: number;

  @IsNumber()
  @Min(0)
  unitCostPerLoose!: number;

  @IsNumber()
  @Min(0)
  sellingPricePerLoose!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  initialPackQuantity?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  initialLooseQuantity?: number;
}

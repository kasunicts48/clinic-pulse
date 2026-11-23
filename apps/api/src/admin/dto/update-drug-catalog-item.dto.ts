import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { InventoryUnit } from '@prisma/client';

export class UpdateDrugCatalogItemDto {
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
  @IsEnum(InventoryUnit)
  packUnit?: InventoryUnit;

  @IsOptional()
  @IsEnum(InventoryUnit)
  looseUnit?: InventoryUnit;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100000)
  looseUnitsPerPack?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  defaultReorderLevelLoose?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  suggestedUnitCostPerLoose?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  suggestedSellingPricePerLoose?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  catalogNote?: string | null;
}

import {
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ImportCatalogDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  catalogItemIds!: string[];

  /** Shared baseline batch for imported zero-stock rows. */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  batchNumber?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  expiryDate?: string;
}

import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class SearchPatientsDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  /** When true, include soft-archived patients in search results. */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  includeInactive?: boolean = false;
}

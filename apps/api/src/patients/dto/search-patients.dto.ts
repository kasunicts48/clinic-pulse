import { IsOptional, IsString, MaxLength } from 'class-validator';

export class SearchPatientsDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;
}

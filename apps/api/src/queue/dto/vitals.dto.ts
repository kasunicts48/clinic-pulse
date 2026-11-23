import { IsNumber, IsString, MaxLength, Min } from 'class-validator';

export class VitalsDto {
  @IsString()
  @MaxLength(40)
  bp!: string;

  @IsNumber()
  @Min(0)
  pulse!: number;

  @IsNumber()
  @Min(0)
  weightKg!: number;

  @IsNumber()
  @Min(0)
  tempC!: number;

  @IsString()
  @MaxLength(40)
  bloodSugar!: string;
}

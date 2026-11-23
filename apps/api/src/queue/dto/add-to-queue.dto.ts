import { Type } from 'class-transformer';
import {
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { VisitType } from '@prisma/client';
import { VitalsDto } from './vitals.dto';

export class AddToQueueDto {
  @IsString()
  @MinLength(1)
  patientId!: string;

  @IsEnum(VisitType)
  visitType!: VisitType;

  @IsOptional()
  @ValidateNested()
  @Type(() => VitalsDto)
  vitals?: VitalsDto;
}

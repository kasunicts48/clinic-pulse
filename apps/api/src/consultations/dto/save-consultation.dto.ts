import { Type } from 'class-transformer';
import {
  IsArray,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PrescriptionItemDto } from '../../prescriptions/dto/prescription-item.dto';
import { VitalsDto } from '../../queue/dto/vitals.dto';

export class SaveConsultationDto {
  @IsString()
  @MinLength(1)
  queueEntryId!: string;

  @IsString()
  @MinLength(1)
  patientId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  doctorName!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(40)
  slmcNumber!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  chiefComplaint!: string;

  @IsString()
  @MaxLength(4000)
  examinationNotes!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  diagnosis!: string;

  @ValidateNested()
  @Type(() => VitalsDto)
  vitals!: VitalsDto;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PrescriptionItemDto)
  items!: PrescriptionItemDto[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  advice?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'followUpDate must be YYYY-MM-DD',
  })
  followUpDate?: string;
}

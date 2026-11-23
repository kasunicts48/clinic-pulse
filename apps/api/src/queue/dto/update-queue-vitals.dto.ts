import { Type } from 'class-transformer';
import { ValidateNested } from 'class-validator';
import { VitalsDto } from './vitals.dto';

export class UpdateQueueVitalsDto {
  @ValidateNested()
  @Type(() => VitalsDto)
  vitals!: VitalsDto;
}

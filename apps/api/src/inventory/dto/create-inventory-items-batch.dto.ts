import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { CreateInventoryItemDto } from './create-inventory-item.dto';

export class CreateInventoryItemsBatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreateInventoryItemDto)
  items!: CreateInventoryItemDto[];
}

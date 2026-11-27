import { IsBoolean } from 'class-validator';

export class UpdateAssistantRevenueDto {
  @IsBoolean()
  restrictRevenue!: boolean;
}

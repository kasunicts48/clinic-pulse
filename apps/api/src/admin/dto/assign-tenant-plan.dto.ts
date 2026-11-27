import { IsString, MinLength } from 'class-validator';

export class AssignTenantPlanDto {
  @IsString()
  @MinLength(1)
  planId!: string;
}

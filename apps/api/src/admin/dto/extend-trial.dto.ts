import { IsInt, Max, Min, Validate } from 'class-validator';
import {
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

@ValidatorConstraint({ name: 'notZeroDays', async: false })
class NotZeroDaysConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value === 'number' && Number.isInteger(value) && value !== 0;
  }

  defaultMessage(): string {
    return 'days must be a non-zero integer between -365 and 365';
  }
}

/** Positive days extend trial; negative days reduce trial. */
export class ExtendTrialDto {
  @IsInt()
  @Min(-365)
  @Max(365)
  @Validate(NotZeroDaysConstraint)
  days!: number;
}

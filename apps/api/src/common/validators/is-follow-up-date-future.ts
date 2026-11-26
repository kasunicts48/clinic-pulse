import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import {
  FOLLOW_UP_DATE_MUST_BE_FUTURE,
  tomorrowLocalDateOnly,
} from '../utils/date-only';

@ValidatorConstraint({ name: 'isFollowUpDateFuture', async: false })
export class IsFollowUpDateFutureConstraint
  implements ValidatorConstraintInterface
{
  validate(value: unknown): boolean {
    if (value === undefined || value === null || value === '') {
      return true;
    }
    if (typeof value !== 'string') {
      return false;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }
    return value >= tomorrowLocalDateOnly();
  }

  defaultMessage(): string {
    return FOLLOW_UP_DATE_MUST_BE_FUTURE;
  }
}

export function IsFollowUpDateFuture(validationOptions?: ValidationOptions) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options: validationOptions,
      constraints: [],
      validator: IsFollowUpDateFutureConstraint,
    });
  };
}

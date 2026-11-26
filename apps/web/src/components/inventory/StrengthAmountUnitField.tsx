import { useId } from 'react'
import {
  COMMON_STRENGTH_UNITS,
  formatStrength,
  parseStrength,
} from '../../utils/stockSuggestions'

export interface StrengthAmountUnitFieldProps {
  amount: string
  unit: string
  onChange: (next: { amount: string; unit: string }) => void
  disabled?: boolean
  inputClassName?: string
  className?: string
}

export function StrengthAmountUnitField({
  amount,
  unit,
  onChange,
  disabled = false,
  inputClassName = 'cp-input',
  className = '',
}: StrengthAmountUnitFieldProps) {
  const amountId = useId()
  const unitId = useId()
  const units = unit && !COMMON_STRENGTH_UNITS.includes(unit)
    ? [unit, ...COMMON_STRENGTH_UNITS]
    : COMMON_STRENGTH_UNITS

  return (
    <div
      className={`flex min-h-9 overflow-hidden rounded-xl border border-border bg-surface focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20 ${className}`}
    >
      <label htmlFor={amountId} className="sr-only">
        Strength amount
      </label>
      <input
        id={amountId}
        value={amount}
        disabled={disabled}
        inputMode="decimal"
        placeholder="500"
        autoComplete="off"
        className={`${inputClassName} min-w-0 flex-1 rounded-none border-0 focus:ring-0`}
        onChange={(event) =>
          onChange({ amount: event.target.value, unit })
        }
      />
      <label htmlFor={unitId} className="sr-only">
        Strength unit
      </label>
      <select
        id={unitId}
        value={unit}
        disabled={disabled}
        aria-label="Strength type"
        className="w-[7.5rem] shrink-0 cursor-pointer border-0 border-l border-border bg-canvas px-2 text-sm text-ink outline-none focus:ring-0 disabled:opacity-60"
        onChange={(event) =>
          onChange({ amount, unit: event.target.value })
        }
      >
        {units.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  )
}

export function strengthPartsFromValue(strength: string): {
  amount: string
  unit: string
} {
  return parseStrength(strength)
}

export function strengthValueFromParts(amount: string, unit: string): string {
  return formatStrength(amount, unit)
}

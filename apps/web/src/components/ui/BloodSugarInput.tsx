import type { BloodSugarUnit } from '../../utils/bloodSugar'
import { BLOOD_SUGAR_UNITS } from '../../utils/bloodSugar'

export interface BloodSugarInputProps {
  id: string
  name?: string
  value: string
  unit: BloodSugarUnit
  onValueChange: (value: string) => void
  onUnitChange: (unit: BloodSugarUnit) => void
  hasError?: boolean
  disabled?: boolean
}

/**
 * Numeric blood-sugar field with unit select embedded in the control.
 */
export function BloodSugarInput({
  id,
  name = 'bloodSugar',
  value,
  unit,
  onValueChange,
  onUnitChange,
  hasError = false,
  disabled = false,
}: BloodSugarInputProps) {
  const unitId = `${id}-unit`
  const borderClass = hasError
    ? 'border-red-400 focus-within:border-red-500 focus-within:ring-red-500/20'
    : 'border-border-strong focus-within:border-accent focus-within:ring-accent/20'

  return (
    <div
      className={`flex overflow-hidden rounded-md border bg-surface focus-within:ring-2 ${borderClass}`}
    >
      <input
        id={id}
        name={name}
        type="number"
        inputMode="decimal"
        step="any"
        min={0}
        value={value}
        disabled={disabled}
        onChange={(event) => onValueChange(event.target.value)}
        placeholder={unit === 'mg/dL' ? '110' : '6.1'}
        aria-invalid={hasError}
        aria-describedby={unitId}
        className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2 text-sm text-ink outline-none"
      />
      <label htmlFor={unitId} className="sr-only">
        Blood sugar unit
      </label>
      <select
        id={unitId}
        name={`${name}Unit`}
        value={unit}
        disabled={disabled}
        onChange={(event) =>
          onUnitChange(event.target.value as BloodSugarUnit)
        }
        className="shrink-0 border-0 border-l border-border bg-surface-muted px-2 py-2 text-sm font-medium text-ink-secondary outline-none"
        aria-label="Blood sugar measure type"
      >
        {BLOOD_SUGAR_UNITS.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  )
}

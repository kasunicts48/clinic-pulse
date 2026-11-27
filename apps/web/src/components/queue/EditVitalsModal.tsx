import { X } from 'lucide-react'
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import type { QueueEntry, Vitals } from '../../types/clinic'
import {
  DEFAULT_BLOOD_SUGAR_UNIT,
  formatBloodSugar,
  parseBloodSugar,
  validateBloodSugarValue,
  type BloodSugarUnit,
} from '../../utils/bloodSugar'
import { BloodSugarInput } from '../ui/BloodSugarInput'

export interface EditVitalsModalProps {
  open: boolean
  entry: QueueEntry | null
  isSubmitting?: boolean
  onClose: () => void
  onSave: (vitals: Vitals) => void
}

type VitalsForm = {
  bp: string
  pulse: string
  weightKg: string
  tempC: string
  bloodSugar: string
  bloodSugarUnit: BloodSugarUnit
}

type FormErrors = Partial<
  Record<'bp' | 'pulse' | 'weightKg' | 'tempC' | 'bloodSugar', string>
>

const BP_PATTERN = /^\d{2,3}\s*\/\s*\d{2,3}$/

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) {
    return null
  }
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : null
}

function vitalsToForm(vitals: Vitals): VitalsForm {
  const bloodSugar = parseBloodSugar(vitals.bloodSugar || '')
  return {
    bp: vitals.bp || '',
    pulse: vitals.pulse ? String(vitals.pulse) : '',
    weightKg: vitals.weightKg ? String(vitals.weightKg) : '',
    tempC: vitals.tempC ? String(vitals.tempC) : '',
    bloodSugar: bloodSugar.value,
    bloodSugarUnit: bloodSugar.unit,
  }
}

export function EditVitalsModal({
  open,
  entry,
  isSubmitting = false,
  onClose,
  onSave,
}: EditVitalsModalProps) {
  const titleId = useId()
  const firstFieldRef = useRef<HTMLInputElement>(null)
  const [vitals, setVitals] = useState<VitalsForm>({
    bp: '',
    pulse: '',
    weightKg: '',
    tempC: '',
    bloodSugar: '',
    bloodSugarUnit: DEFAULT_BLOOD_SUGAR_UNIT,
  })
  const [errors, setErrors] = useState<FormErrors>({})

  useEffect(() => {
    if (!open || !entry) {
      return
    }
    setVitals(vitalsToForm(entry.vitals))
    setErrors({})
    const frame = window.requestAnimationFrame(() => {
      firstFieldRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [open, entry])

  useEffect(() => {
    if (!open) {
      return
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open || !entry) {
    return null
  }

  const fieldClass = (hasError: boolean) =>
    `w-full rounded-md border bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-accent/20 ${
      hasError
        ? 'border-red-400 focus:border-red-500'
        : 'border-border-strong focus:border-accent'
    }`

  const validate = (): Vitals | null => {
    const nextErrors: FormErrors = {}
    const bp = vitals.bp.trim()
    const pulse = parseOptionalNumber(vitals.pulse)
    const weightKg = parseOptionalNumber(vitals.weightKg)
    const tempC = parseOptionalNumber(vitals.tempC)
    const bloodSugarError = validateBloodSugarValue(
      vitals.bloodSugar,
      vitals.bloodSugarUnit,
    )

    if (bp && !BP_PATTERN.test(bp)) {
      nextErrors.bp = 'Use format like 120/80.'
    }
    if (vitals.pulse.trim() && pulse === null) {
      nextErrors.pulse = 'Enter pulse in bpm.'
    }
    if (pulse !== null && (pulse < 20 || pulse > 250)) {
      nextErrors.pulse = 'Pulse should be between 20 and 250 bpm.'
    }
    if (vitals.weightKg.trim() && weightKg === null) {
      nextErrors.weightKg = 'Enter weight in kg.'
    }
    if (weightKg !== null && (weightKg <= 0 || weightKg > 400)) {
      nextErrors.weightKg = 'Enter a realistic weight in kg.'
    }
    if (vitals.tempC.trim() && tempC === null) {
      nextErrors.tempC = 'Enter temperature in °C.'
    }
    if (tempC !== null && (tempC < 30 || tempC > 45)) {
      nextErrors.tempC = 'Temperature should be between 30 and 45 °C.'
    }
    if (bloodSugarError) {
      nextErrors.bloodSugar = bloodSugarError
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      return null
    }

    return {
      bp: bp.replace(/\s+/g, ''),
      pulse: pulse ?? 0,
      weightKg: weightKg ?? 0,
      tempC: tempC ?? 0,
      bloodSugar: formatBloodSugar(
        vitals.bloodSugar,
        vitals.bloodSugarUnit,
      ),
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const payload = validate()
    if (!payload) {
      return
    }
    onSave(payload)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="presentation"
    >
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label="Close edit vitals modal"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex max-h-[min(90vh,36rem)] w-full max-w-lg flex-col overflow-hidden rounded-[1.25rem] border border-border bg-surface shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-ink">
              Edit vitals
            </h2>
            <p className="mt-0.5 truncate text-sm text-muted">
              <span className="font-mono text-xs">{entry.tokenNumber}</span>
              {' · '}
              {entry.patient.fullName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Close"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
          noValidate
        >
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            <p className="text-sm text-muted">
              Update intake vitals for this visit. Blank optional fields save as
              empty / zero.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 sm:col-span-1">
                <label
                  htmlFor="edit-vitals-bp"
                  className="mb-1 block text-sm font-medium text-ink-secondary"
                >
                  Blood pressure
                </label>
                <input
                  ref={firstFieldRef}
                  id="edit-vitals-bp"
                  name="bp"
                  value={vitals.bp}
                  onChange={(event) =>
                    setVitals((prev) => ({ ...prev, bp: event.target.value }))
                  }
                  placeholder="120/80"
                  className={fieldClass(Boolean(errors.bp))}
                  aria-invalid={Boolean(errors.bp)}
                />
                {errors.bp ? (
                  <p className="mt-1 text-xs text-red-600">{errors.bp}</p>
                ) : (
                  <p className="mt-1 text-sm text-muted">e.g. 120/80</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="edit-vitals-pulse"
                  className="mb-1 block text-sm font-medium text-ink-secondary"
                >
                  Pulse (bpm)
                </label>
                <input
                  id="edit-vitals-pulse"
                  name="pulse"
                  type="number"
                  inputMode="numeric"
                  value={vitals.pulse}
                  onChange={(event) =>
                    setVitals((prev) => ({
                      ...prev,
                      pulse: event.target.value,
                    }))
                  }
                  placeholder="72"
                  className={fieldClass(Boolean(errors.pulse))}
                  aria-invalid={Boolean(errors.pulse)}
                />
                {errors.pulse ? (
                  <p className="mt-1 text-xs text-red-600">{errors.pulse}</p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="edit-vitals-weight"
                  className="mb-1 block text-sm font-medium text-ink-secondary"
                >
                  Weight (kg)
                </label>
                <input
                  id="edit-vitals-weight"
                  name="weightKg"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  value={vitals.weightKg}
                  onChange={(event) =>
                    setVitals((prev) => ({
                      ...prev,
                      weightKg: event.target.value,
                    }))
                  }
                  placeholder="65"
                  className={fieldClass(Boolean(errors.weightKg))}
                  aria-invalid={Boolean(errors.weightKg)}
                />
                {errors.weightKg ? (
                  <p className="mt-1 text-xs text-red-600">{errors.weightKg}</p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="edit-vitals-temp"
                  className="mb-1 block text-sm font-medium text-ink-secondary"
                >
                  Temperature (°C)
                </label>
                <input
                  id="edit-vitals-temp"
                  name="tempC"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  value={vitals.tempC}
                  onChange={(event) =>
                    setVitals((prev) => ({
                      ...prev,
                      tempC: event.target.value,
                    }))
                  }
                  placeholder="36.8"
                  className={fieldClass(Boolean(errors.tempC))}
                  aria-invalid={Boolean(errors.tempC)}
                />
                {errors.tempC ? (
                  <p className="mt-1 text-xs text-red-600">{errors.tempC}</p>
                ) : null}
              </div>

              <div className="col-span-2">
                <label
                  htmlFor="edit-vitals-bs"
                  className="mb-1 block text-sm font-medium text-ink-secondary"
                >
                  Blood sugar
                </label>
                <BloodSugarInput
                  id="edit-vitals-bs"
                  value={vitals.bloodSugar}
                  unit={vitals.bloodSugarUnit}
                  onValueChange={(bloodSugar) =>
                    setVitals((prev) => ({ ...prev, bloodSugar }))
                  }
                  onUnitChange={(bloodSugarUnit) =>
                    setVitals((prev) => ({ ...prev, bloodSugarUnit }))
                  }
                  hasError={Boolean(errors.bloodSugar)}
                  disabled={isSubmitting}
                />
                {errors.bloodSugar ? (
                  <p className="mt-1 text-xs text-red-600">{errors.bloodSugar}</p>
                ) : (
                  <p className="mt-1 text-sm text-muted">
                    Choose mg/dL or mmol/L
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="cp-btn"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="cp-btn-primary"
            >
              {isSubmitting ? 'Saving…' : 'Save vitals'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

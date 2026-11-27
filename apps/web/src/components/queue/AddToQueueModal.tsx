import { AlertTriangle, X } from 'lucide-react'
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import type { Patient, VisitType, Vitals } from '../../types/clinic'
import {
  formatBloodSugar,
  validateBloodSugarValue,
} from '../../utils/bloodSugar'
import {
  EMPTY_VITALS_FORM,
  vitalsToFormFields,
  type VitalsFormFields,
} from '../../utils/vitals'
import { BloodSugarInput } from '../ui/BloodSugarInput'

export type AddToQueuePayload = {
  patientId: string
  visitType: VisitType
  vitals: Vitals
}

export interface AddToQueueModalProps {
  open: boolean
  patient: Patient | null
  /** Prefill from last visit / prior queue vitals when re-adding a patient. */
  initialVitals?: Vitals | null
  onClose: () => void
  onConfirm: (payload: AddToQueuePayload) => void
  isSubmitting?: boolean
}

type VitalsForm = VitalsFormFields

type FormErrors = Partial<
  Record<'visitType' | 'bp' | 'pulse' | 'weightKg' | 'tempC' | 'bloodSugar', string>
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

export function AddToQueueModal({
  open,
  patient,
  initialVitals = null,
  onClose,
  onConfirm,
  isSubmitting = false,
}: AddToQueueModalProps) {
  const titleId = useId()
  const firstFieldRef = useRef<HTMLButtonElement>(null)
  const [visitType, setVisitType] = useState<VisitType>('WALK_IN')
  const [vitals, setVitals] = useState<VitalsForm>(EMPTY_VITALS_FORM)
  const [errors, setErrors] = useState<FormErrors>({})
  const [prefilledFromPrevious, setPrefilledFromPrevious] = useState(false)
  const prefillAppliedKeyRef = useRef<string | null>(null)

  useEffect(() => {
    if (!open) {
      prefillAppliedKeyRef.current = null
      return
    }
    setVisitType('WALK_IN')
    setVitals(EMPTY_VITALS_FORM)
    setPrefilledFromPrevious(false)
    setErrors({})
    const frame = window.requestAnimationFrame(() => {
      firstFieldRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [open, patient?.id])

  useEffect(() => {
    if (!open || !patient || !initialVitals) {
      return
    }
    const key = [
      patient.id,
      initialVitals.bp,
      initialVitals.pulse,
      initialVitals.weightKg,
      initialVitals.tempC,
      initialVitals.bloodSugar,
    ].join('|')
    if (prefillAppliedKeyRef.current === key) {
      return
    }

    let didApply = false
    setVitals((prev) => {
      const stillEmpty =
        !prev.bp.trim() &&
        !prev.pulse.trim() &&
        !prev.weightKg.trim() &&
        !prev.tempC.trim() &&
        !prev.bloodSugar.trim()
      // Apply on open, or when a fresh patient fetch arrives before the user types.
      if (!stillEmpty && prefillAppliedKeyRef.current !== null) {
        return prev
      }
      didApply = true
      prefillAppliedKeyRef.current = key
      return vitalsToFormFields(initialVitals)
    })
    if (didApply) {
      setPrefilledFromPrevious(true)
    }
  }, [open, patient, initialVitals])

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

  if (!open || !patient) {
    return null
  }

  const hasAllergies = patient.allergies.length > 0
  const hasChronic = patient.chronicConditions.length > 0
  const hasRisks = hasAllergies || hasChronic

  const fieldClass = (hasError: boolean) =>
    `w-full rounded-md border bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-accent/20 ${
      hasError
        ? 'border-red-400 focus:border-red-500'
        : 'border-border-strong focus:border-accent'
    }`

  const validate = (): AddToQueuePayload | null => {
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

    const normalizedBp = bp.replace(/\s+/g, '')

    return {
      patientId: patient.id,
      visitType,
      vitals: {
        bp: normalizedBp,
        pulse: pulse ?? 0,
        weightKg: weightKg ?? 0,
        tempC: tempC ?? 0,
        bloodSugar: formatBloodSugar(
          vitals.bloodSugar,
          vitals.bloodSugarUnit,
        ),
      },
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const payload = validate()
    if (!payload) {
      return
    }
    onConfirm(payload)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label="Close add to queue modal"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex max-h-[min(90vh,40rem)] w-full max-w-lg flex-col overflow-hidden rounded-[1.25rem] border border-border bg-surface shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-ink">
              Add to today’s queue
            </h2>
            <p className="mt-0.5 truncate text-sm text-muted">
              {patient.fullName}{' '}
              <span className="font-mono text-xs text-muted">
                {patient.clinicPatientCode}
              </span>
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

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {hasRisks ? (
              <div
                className="space-y-2 rounded-md border border-red-400 bg-red-50 px-3 py-2.5"
                role="alert"
              >
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-red-900 uppercase">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  Clinical risk alerts
                </p>
                {hasAllergies ? (
                  <div>
                    <p className="text-xs font-medium text-red-800">Allergies</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {patient.allergies.map((allergy) => (
                        <span
                          key={allergy}
                          className="inline-flex rounded border border-red-400 bg-surface px-1.5 py-0.5 text-xs font-semibold text-red-900"
                        >
                          {allergy}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
                {hasChronic ? (
                  <div>
                    <p className="text-xs font-medium text-orange-900">
                      Chronic conditions
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {patient.chronicConditions.map((condition) => (
                        <span
                          key={condition}
                          className="inline-flex rounded border border-orange-400 bg-orange-50 px-1.5 py-0.5 text-xs font-medium text-orange-950"
                        >
                          {condition}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="rounded-md border border-border bg-canvas px-3 py-2 text-xs text-muted">
                No allergies or chronic conditions on file.
              </p>
            )}

            <fieldset>
              <legend className="mb-2 text-xs font-medium text-ink-secondary">
                Visit type <span className="text-red-600">*</span>
              </legend>
              <div className="grid grid-cols-2 gap-2" role="radiogroup">
                <button
                  ref={firstFieldRef}
                  type="button"
                  onClick={() => setVisitType('WALK_IN')}
                  aria-pressed={visitType === 'WALK_IN'}
                  className={`rounded-md border px-3 py-2 text-sm font-medium ${
                    visitType === 'WALK_IN'
                      ? 'border-accent bg-accent text-white dark:text-gray-950'
                      : 'border-border-strong bg-surface text-ink-secondary hover:bg-canvas'
                  }`}
                >
                  Walk-in
                </button>
                <button
                  type="button"
                  onClick={() => setVisitType('APPOINTMENT')}
                  aria-pressed={visitType === 'APPOINTMENT'}
                  className={`rounded-md border px-3 py-2 text-sm font-medium ${
                    visitType === 'APPOINTMENT'
                      ? 'border-accent bg-accent text-white dark:text-gray-950'
                      : 'border-border-strong bg-surface text-ink-secondary hover:bg-canvas'
                  }`}
                >
                  Appointment
                </button>
              </div>
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="text-xs font-medium text-ink-secondary">
                Vitals intake
              </legend>
              <p className="text-sm text-muted">
                {prefilledFromPrevious
                  ? 'Prefilled from this patient’s last recorded vitals — adjust if needed.'
                  : 'Optional at reception — blank fields save as empty / zero.'}
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2 sm:col-span-1">
                  <label
                    htmlFor="queue-bp"
                    className="mb-1 block text-sm font-medium text-ink-secondary"
                  >
                    Blood pressure
                  </label>
                  <input
                    id="queue-bp"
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
                    htmlFor="queue-pulse"
                    className="mb-1 block text-sm font-medium text-ink-secondary"
                  >
                    Pulse (bpm)
                  </label>
                  <input
                    id="queue-pulse"
                    name="pulse"
                    type="number"
                    inputMode="numeric"
                    value={vitals.pulse}
                    onChange={(event) =>
                      setVitals((prev) => ({ ...prev, pulse: event.target.value }))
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
                    htmlFor="queue-weight"
                    className="mb-1 block text-sm font-medium text-ink-secondary"
                  >
                    Weight (kg)
                  </label>
                  <input
                    id="queue-weight"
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
                    htmlFor="queue-temp"
                    className="mb-1 block text-sm font-medium text-ink-secondary"
                  >
                    Temperature (°C)
                  </label>
                  <input
                    id="queue-temp"
                    name="tempC"
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    value={vitals.tempC}
                    onChange={(event) =>
                      setVitals((prev) => ({ ...prev, tempC: event.target.value }))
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
                    htmlFor="queue-sugar"
                    className="mb-1 block text-sm font-medium text-ink-secondary"
                  >
                    Blood sugar
                  </label>
                  <BloodSugarInput
                    id="queue-sugar"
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
            </fieldset>
          </div>

          <div className="flex gap-2 border-t border-border px-4 py-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-md border border-border-strong bg-surface px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-canvas"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 rounded-md border border-accent bg-accent px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Adding…' : 'Add to queue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

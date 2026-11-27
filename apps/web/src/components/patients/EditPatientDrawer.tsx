import { X } from 'lucide-react'
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import type { Patient } from '../../types/clinic'
import type { UpdatePatientInput } from '../../types/clinicApi'
import {
  ALLERGY_SUGGESTIONS,
  CHRONIC_CONDITION_SUGGESTIONS,
  uniqueClinicalTags,
} from '../../utils/clinicalFactorSuggestions'
import { StatusBanner } from '../ui/StatusBanner'
import { SuggestChipField } from '../ui/SuggestChipField'

export interface EditPatientDrawerProps {
  open: boolean
  patient: Patient | null
  /** Doctor/admin may change allergies & chronic conditions. */
  canEditClinicalFactors?: boolean
  isSubmitting?: boolean
  errorMessage?: string | null
  onClose: () => void
  onSave: (input: UpdatePatientInput) => void
}

type FormErrors = Partial<
  Record<'fullName' | 'nic' | 'dob' | 'age' | 'gender' | 'phone' | 'address', string>
>

const OLD_NIC_PATTERN = /^\d{9}[VvXx]$/
const NEW_NIC_PATTERN = /^\d{12}$/

function isValidSriLankanNic(value: string): boolean {
  const normalized = value.trim()
  return OLD_NIC_PATTERN.test(normalized) || NEW_NIC_PATTERN.test(normalized)
}

function ageFromDob(dob: string): number | null {
  if (!dob) {
    return null
  }
  const birth = new Date(`${dob}T00:00:00`)
  if (Number.isNaN(birth.getTime())) {
    return null
  }
  const today = new Date()
  let age = today.getFullYear() - birth.getFullYear()
  const monthDelta = today.getMonth() - birth.getMonth()
  if (monthDelta < 0 || (monthDelta === 0 && today.getDate() < birth.getDate())) {
    age -= 1
  }
  return age >= 0 ? age : null
}

export function EditPatientDrawer({
  open,
  patient,
  canEditClinicalFactors = false,
  isSubmitting = false,
  errorMessage = null,
  onClose,
  onSave,
}: EditPatientDrawerProps) {
  const titleId = useId()
  const firstFieldRef = useRef<HTMLInputElement>(null)
  const [fullName, setFullName] = useState('')
  const [nic, setNic] = useState('')
  const [dob, setDob] = useState('')
  const [age, setAge] = useState('')
  const [gender, setGender] = useState<'' | Patient['gender']>('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [allergies, setAllergies] = useState<string[]>([])
  const [chronicConditions, setChronicConditions] = useState<string[]>([])
  const [errors, setErrors] = useState<FormErrors>({})

  useEffect(() => {
    if (!open || !patient) {
      return
    }
    setFullName(patient.fullName)
    setNic(patient.nic ?? '')
    setDob(patient.dob ?? '')
    setAge(String(patient.age))
    setGender(patient.gender)
    setPhone(patient.phone)
    setAddress(patient.address)
    setAllergies(patient.allergies)
    setChronicConditions(patient.chronicConditions)
    setErrors({})
    const frame = window.requestAnimationFrame(() => {
      firstFieldRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [open, patient])

  useEffect(() => {
    if (!open) {
      return
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, isSubmitting, onClose])

  if (!open || !patient) {
    return null
  }

  const fieldClass = (hasError: boolean) =>
    `w-full rounded-md border bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-accent/20 ${
      hasError
        ? 'border-red-400 focus:border-red-500'
        : 'border-border-strong focus:border-accent'
    }`

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: FormErrors = {}
    const trimmedName = fullName.trim()
    const trimmedPhone = phone.trim()
    const trimmedAddress = address.trim()
    const trimmedNic = nic.trim()
    const trimmedDob = dob.trim()
    const ageValue = age.trim() === '' ? NaN : Number(age)

    if (!trimmedName) {
      nextErrors.fullName = 'Full name is required.'
    }
    if (!gender) {
      nextErrors.gender = 'Select a gender.'
    }
    if (!trimmedPhone) {
      nextErrors.phone = 'Mobile number is required.'
    }
    if (!trimmedAddress) {
      nextErrors.address = 'Address is required.'
    }
    if (trimmedNic && !isValidSriLankanNic(trimmedNic)) {
      nextErrors.nic =
        'Use old format (9 digits + V/X) or new format (12 digits).'
    }
    if (trimmedDob) {
      const derived = ageFromDob(trimmedDob)
      if (derived === null) {
        nextErrors.dob = 'Enter a valid date of birth.'
      }
    }
    if (!Number.isFinite(ageValue) || ageValue < 0 || ageValue > 130) {
      nextErrors.age = 'Enter a valid age, or pick a date of birth.'
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0 || !gender) {
      return
    }

    const payload: UpdatePatientInput = {
      fullName: trimmedName,
      nic: trimmedNic || null,
      dob: trimmedDob || null,
      age: ageValue,
      gender,
      phone: trimmedPhone,
      address: trimmedAddress,
    }
    if (canEditClinicalFactors) {
      payload.allergies = uniqueClinicalTags(allergies)
      payload.chronicConditions = uniqueClinicalTags(chronicConditions)
    }
    onSave(payload)
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="presentation">
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label="Close edit patient drawer"
        disabled={isSubmitting}
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex h-full w-full max-w-lg flex-col border-l border-border bg-surface shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-ink">
              Edit patient
            </h2>
            <p className="mt-0.5 font-mono text-xs text-muted">
              {patient.clinicPatientCode}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Close"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            <div>
              <label
                htmlFor="edit-full-name"
                className="mb-1 block text-sm font-medium text-ink-secondary"
              >
                Full name <span className="text-red-600">*</span>
              </label>
              <input
                ref={firstFieldRef}
                id="edit-full-name"
                value={fullName}
                disabled={isSubmitting}
                onChange={(event) => setFullName(event.target.value)}
                className={fieldClass(Boolean(errors.fullName))}
              />
              {errors.fullName ? (
                <p className="mt-1 text-xs text-danger">{errors.fullName}</p>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="edit-phone"
                  className="mb-1 block text-sm font-medium text-ink-secondary"
                >
                  Phone <span className="text-red-600">*</span>
                </label>
                <input
                  id="edit-phone"
                  value={phone}
                  disabled={isSubmitting}
                  onChange={(event) => setPhone(event.target.value)}
                  className={fieldClass(Boolean(errors.phone))}
                />
                {errors.phone ? (
                  <p className="mt-1 text-xs text-danger">{errors.phone}</p>
                ) : null}
              </div>
              <div>
                <label
                  htmlFor="edit-nic"
                  className="mb-1 block text-sm font-medium text-ink-secondary"
                >
                  NIC
                </label>
                <input
                  id="edit-nic"
                  value={nic}
                  disabled={isSubmitting}
                  onChange={(event) => setNic(event.target.value)}
                  className={fieldClass(Boolean(errors.nic))}
                />
                {errors.nic ? (
                  <p className="mt-1 text-xs text-danger">{errors.nic}</p>
                ) : null}
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-address"
                className="mb-1 block text-sm font-medium text-ink-secondary"
              >
                Address <span className="text-red-600">*</span>
              </label>
              <textarea
                id="edit-address"
                rows={2}
                value={address}
                disabled={isSubmitting}
                onChange={(event) => setAddress(event.target.value)}
                className={fieldClass(Boolean(errors.address))}
              />
              {errors.address ? (
                <p className="mt-1 text-xs text-danger">{errors.address}</p>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="edit-gender"
                  className="mb-1 block text-sm font-medium text-ink-secondary"
                >
                  Gender <span className="text-red-600">*</span>
                </label>
                <select
                  id="edit-gender"
                  value={gender}
                  disabled={isSubmitting}
                  onChange={(event) =>
                    setGender(event.target.value as '' | Patient['gender'])
                  }
                  className={fieldClass(Boolean(errors.gender))}
                >
                  <option value="">Select</option>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
                {errors.gender ? (
                  <p className="mt-1 text-xs text-danger">{errors.gender}</p>
                ) : null}
              </div>
              <div>
                <label
                  htmlFor="edit-dob"
                  className="mb-1 block text-sm font-medium text-ink-secondary"
                >
                  Date of birth
                </label>
                <input
                  id="edit-dob"
                  type="date"
                  value={dob}
                  disabled={isSubmitting}
                  onChange={(event) => {
                    const nextDob = event.target.value
                    setDob(nextDob)
                    const derived = ageFromDob(nextDob)
                    if (derived !== null) {
                      setAge(String(derived))
                    }
                  }}
                  className={fieldClass(Boolean(errors.dob))}
                />
                {errors.dob ? (
                  <p className="mt-1 text-xs text-danger">{errors.dob}</p>
                ) : null}
              </div>
              <div>
                <label
                  htmlFor="edit-age"
                  className="mb-1 block text-sm font-medium text-ink-secondary"
                >
                  Age <span className="text-red-600">*</span>
                </label>
                <input
                  id="edit-age"
                  type="number"
                  min={0}
                  max={130}
                  value={age}
                  disabled={isSubmitting}
                  onChange={(event) => setAge(event.target.value)}
                  className={fieldClass(Boolean(errors.age))}
                />
                {errors.age ? (
                  <p className="mt-1 text-xs text-danger">{errors.age}</p>
                ) : null}
              </div>
            </div>

            {canEditClinicalFactors ? (
              <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/60 p-3 dark:border-red-900/50 dark:bg-red-950/20">
                <SuggestChipField
                  id="edit-allergies"
                  label="Known allergies"
                  values={allergies}
                  suggestions={ALLERGY_SUGGESTIONS}
                  tone="allergy"
                  disabled={isSubmitting}
                  placeholder="Search penicillin, sulfa, NSAID…"
                  onChange={setAllergies}
                />
                <SuggestChipField
                  id="edit-chronic"
                  label="Chronic conditions"
                  values={chronicConditions}
                  suggestions={CHRONIC_CONDITION_SUGGESTIONS}
                  tone="chronic"
                  disabled={isSubmitting}
                  placeholder="Search hypertension, asthma, diabetes…"
                  onChange={setChronicConditions}
                />
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-canvas px-3 py-2.5 text-sm text-muted">
                Allergies and chronic conditions can only be edited by a clinic
                doctor.
                {(patient.allergies.length > 0 ||
                  patient.chronicConditions.length > 0) && (
                  <span className="mt-1 block text-ink-secondary">
                    {patient.allergies.length > 0
                      ? `Allergies: ${patient.allergies.join(', ')}`
                      : null}
                    {patient.allergies.length > 0 &&
                    patient.chronicConditions.length > 0
                      ? ' · '
                      : null}
                    {patient.chronicConditions.length > 0
                      ? `Chronic: ${patient.chronicConditions.join(', ')}`
                      : null}
                  </span>
                )}
              </div>
            )}

            {errorMessage ? (
              <StatusBanner message={errorMessage} tone="error" />
            ) : null}
          </div>

          <div className="flex justify-end gap-2 border-t border-border px-4 py-3">
            <button
              type="button"
              className="cp-btn"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cp-btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </aside>
    </div>
  )
}

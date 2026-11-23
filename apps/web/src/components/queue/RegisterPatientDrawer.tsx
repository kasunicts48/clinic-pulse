import { X } from 'lucide-react'
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import type { Patient } from '../../types/clinic'

export type RegisterPatientPayload = {
  fullName: string
  nic?: string
  dob?: string
  age: number
  gender: Patient['gender']
  phone: string
  address: string
  allergies: string[]
  chronicConditions: string[]
}

export interface RegisterPatientDrawerProps {
  open: boolean
  onClose: () => void
  onRegister: (payload: RegisterPatientPayload) => void
  isSubmitting?: boolean
}

type FormErrors = Partial<
  Record<'fullName' | 'nic' | 'dob' | 'age' | 'gender' | 'phone' | 'address', string>
>

const EMPTY_FORM = {
  fullName: '',
  nic: '',
  dob: '',
  age: '',
  gender: '' as '' | Patient['gender'],
  phone: '',
  address: '',
  allergyInput: '',
  chronicInput: '',
  allergies: [] as string[],
  chronicConditions: [] as string[],
}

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

function parseTagList(raw: string): string[] {
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
}

function uniqueTags(tags: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const tag of tags) {
    const key = tag.toLowerCase()
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    result.push(tag)
  }
  return result
}

export function RegisterPatientDrawer({
  open,
  onClose,
  onRegister,
  isSubmitting = false,
}: RegisterPatientDrawerProps) {
  const titleId = useId()
  const firstFieldRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState<FormErrors>({})

  useEffect(() => {
    if (!open) {
      return
    }
    setForm(EMPTY_FORM)
    setErrors({})
    const frame = window.requestAnimationFrame(() => {
      firstFieldRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [open])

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

  if (!open) {
    return null
  }

  const commitAllergyInput = () => {
    const next = uniqueTags([...form.allergies, ...parseTagList(form.allergyInput)])
    setForm((prev) => ({ ...prev, allergies: next, allergyInput: '' }))
  }

  const commitChronicInput = () => {
    const next = uniqueTags([
      ...form.chronicConditions,
      ...parseTagList(form.chronicInput),
    ])
    setForm((prev) => ({ ...prev, chronicConditions: next, chronicInput: '' }))
  }

  const handleTagKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    kind: 'allergy' | 'chronic',
  ) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      if (kind === 'allergy') {
        commitAllergyInput()
      } else {
        commitChronicInput()
      }
    }
  }

  const validate = (): RegisterPatientPayload | null => {
    const nextErrors: FormErrors = {}
    const fullName = form.fullName.trim()
    const phone = form.phone.trim()
    const address = form.address.trim()
    const nic = form.nic.trim()
    const dob = form.dob.trim()
    const ageValue = form.age.trim() === '' ? NaN : Number(form.age)

    if (!fullName) {
      nextErrors.fullName = 'Full name is required.'
    }
    if (!form.gender) {
      nextErrors.gender = 'Select a gender.'
    }
    if (!phone) {
      nextErrors.phone = 'Mobile number is required.'
    }
    if (!address) {
      nextErrors.address = 'Address is required.'
    }
    if (nic && !isValidSriLankanNic(nic)) {
      nextErrors.nic =
        'Use old format (9 digits + V/X) or new format (12 digits).'
    }
    if (dob) {
      const derived = ageFromDob(dob)
      if (derived === null) {
        nextErrors.dob = 'Enter a valid date of birth.'
      }
    }
    if (!Number.isFinite(ageValue) || ageValue < 0 || ageValue > 130) {
      nextErrors.age = 'Enter a valid age, or pick a date of birth.'
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0 || !form.gender) {
      return null
    }

    return {
      fullName,
      nic: nic || undefined,
      dob: dob || undefined,
      age: ageValue,
      gender: form.gender,
      phone,
      address,
      allergies: uniqueTags([
        ...form.allergies,
        ...parseTagList(form.allergyInput),
      ]),
      chronicConditions: uniqueTags([
        ...form.chronicConditions,
        ...parseTagList(form.chronicInput),
      ]),
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const payload = validate()
    if (!payload) {
      return
    }
    onRegister(payload)
  }

  const fieldClass = (hasError: boolean) =>
    `w-full rounded-md border bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-accent/20 ${
      hasError
        ? 'border-red-400 focus:border-red-500'
        : 'border-border-strong focus:border-accent'
    }`

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="presentation">
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label="Close register patient drawer"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div>
            <h2 id={titleId} className="text-base font-semibold text-ink">
              Register patient
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              FR-3.1 intake · Esc closes
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-surface-muted hover:text-ink"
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
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            <div>
              <label
                htmlFor="register-full-name"
                className="mb-1 block text-sm font-medium text-ink-secondary"
              >
                Full name <span className="text-red-600">*</span>
              </label>
              <input
                ref={firstFieldRef}
                id="register-full-name"
                name="fullName"
                value={form.fullName}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, fullName: event.target.value }))
                }
                className={fieldClass(Boolean(errors.fullName))}
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? 'register-full-name-error' : undefined}
                autoComplete="name"
              />
              {errors.fullName ? (
                <p id="register-full-name-error" className="mt-1 text-xs text-red-600">
                  {errors.fullName}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="register-nic"
                className="mb-1 block text-sm font-medium text-ink-secondary"
              >
                NIC <span className="font-normal text-muted">(optional)</span>
              </label>
              <input
                id="register-nic"
                name="nic"
                value={form.nic}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, nic: event.target.value }))
                }
                placeholder="123456789V or 200012345678"
                className={fieldClass(Boolean(errors.nic))}
                aria-invalid={Boolean(errors.nic)}
                aria-describedby="register-nic-hint"
              />
              <p id="register-nic-hint" className="mt-1 text-sm text-muted">
                Old: 9 digits + V/X · New: 12 digits
              </p>
              {errors.nic ? (
                <p className="mt-1 text-xs text-red-600">{errors.nic}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="register-dob"
                  className="mb-1 block text-sm font-medium text-ink-secondary"
                >
                  Date of birth
                </label>
                <input
                  id="register-dob"
                  name="dob"
                  type="date"
                  value={form.dob}
                  onChange={(event) => {
                    const dob = event.target.value
                    const derived = ageFromDob(dob)
                    setForm((prev) => ({
                      ...prev,
                      dob,
                      age: derived === null ? prev.age : String(derived),
                    }))
                  }}
                  className={fieldClass(Boolean(errors.dob))}
                  aria-invalid={Boolean(errors.dob)}
                />
                {errors.dob ? (
                  <p className="mt-1 text-xs text-red-600">{errors.dob}</p>
                ) : null}
              </div>
              <div>
                <label
                  htmlFor="register-age"
                  className="mb-1 block text-sm font-medium text-ink-secondary"
                >
                  Age <span className="text-red-600">*</span>
                </label>
                <input
                  id="register-age"
                  name="age"
                  type="number"
                  min={0}
                  max={130}
                  value={form.age}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, age: event.target.value }))
                  }
                  className={fieldClass(Boolean(errors.age))}
                  aria-invalid={Boolean(errors.age)}
                  aria-describedby={errors.age ? 'register-age-error' : undefined}
                />
                {errors.age ? (
                  <p id="register-age-error" className="mt-1 text-xs text-red-600">
                    {errors.age}
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-muted">Auto-fills from DOB</p>
                )}
              </div>
            </div>

            <fieldset>
              <legend className="mb-1 text-xs font-medium text-ink-secondary">
                Gender <span className="text-red-600">*</span>
              </legend>
              <div className="flex flex-wrap gap-3" role="radiogroup" aria-invalid={Boolean(errors.gender)}>
                {(
                  [
                    ['MALE', 'Male'],
                    ['FEMALE', 'Female'],
                    ['OTHER', 'Other'],
                  ] as const
                ).map(([value, label]) => (
                  <label
                    key={value}
                    className="inline-flex items-center gap-1.5 text-sm text-ink-secondary"
                  >
                    <input
                      type="radio"
                      name="gender"
                      value={value}
                      checked={form.gender === value}
                      onChange={() =>
                        setForm((prev) => ({ ...prev, gender: value }))
                      }
                      className="accent-accent"
                    />
                    {label}
                  </label>
                ))}
              </div>
              {errors.gender ? (
                <p className="mt-1 text-xs text-red-600">{errors.gender}</p>
              ) : null}
            </fieldset>

            <div>
              <label
                htmlFor="register-phone"
                className="mb-1 block text-sm font-medium text-ink-secondary"
              >
                Mobile number <span className="text-red-600">*</span>
              </label>
              <input
                id="register-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                value={form.phone}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, phone: event.target.value }))
                }
                placeholder="0771234567"
                className={fieldClass(Boolean(errors.phone))}
                aria-invalid={Boolean(errors.phone)}
                autoComplete="tel"
              />
              {errors.phone ? (
                <p className="mt-1 text-xs text-red-600">{errors.phone}</p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="register-address"
                className="mb-1 block text-sm font-medium text-ink-secondary"
              >
                Address <span className="text-red-600">*</span>
              </label>
              <textarea
                id="register-address"
                name="address"
                rows={2}
                value={form.address}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, address: event.target.value }))
                }
                className={fieldClass(Boolean(errors.address))}
                aria-invalid={Boolean(errors.address)}
              />
              {errors.address ? (
                <p className="mt-1 text-xs text-red-600">{errors.address}</p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="register-allergies"
                className="mb-1 block text-sm font-medium text-ink-secondary"
              >
                Known allergies
              </label>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {form.allergies.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        allergies: prev.allergies.filter((item) => item !== tag),
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-50 px-1.5 py-0.5 text-xs font-semibold text-red-800"
                  >
                    {tag}
                    <span aria-hidden="true">×</span>
                    <span className="sr-only">Remove {tag}</span>
                  </button>
                ))}
              </div>
              <input
                id="register-allergies"
                value={form.allergyInput}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, allergyInput: event.target.value }))
                }
                onKeyDown={(event) => handleTagKeyDown(event, 'allergy')}
                onBlur={commitAllergyInput}
                placeholder="Penicillin, Sulfa… (Enter or comma)"
                className={fieldClass(false)}
              />
            </div>

            <div>
              <label
                htmlFor="register-chronic"
                className="mb-1 block text-sm font-medium text-ink-secondary"
              >
                Chronic conditions
              </label>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {form.chronicConditions.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        chronicConditions: prev.chronicConditions.filter(
                          (item) => item !== tag,
                        ),
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded border border-orange-300 bg-orange-50 px-1.5 py-0.5 text-xs font-medium text-orange-900"
                  >
                    {tag}
                    <span aria-hidden="true">×</span>
                    <span className="sr-only">Remove {tag}</span>
                  </button>
                ))}
              </div>
              <input
                id="register-chronic"
                value={form.chronicInput}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, chronicInput: event.target.value }))
                }
                onKeyDown={(event) => handleTagKeyDown(event, 'chronic')}
                onBlur={commitChronicInput}
                placeholder="Hypertension, Asthma… (Enter or comma)"
                className={fieldClass(false)}
              />
            </div>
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
              {isSubmitting ? 'Saving…' : 'Register patient'}
            </button>
          </div>
        </form>
      </aside>
    </div>
  )
}

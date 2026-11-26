import { History, Plus, X } from 'lucide-react'
import {
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import type { Patient, Vitals } from '../../types/clinic'
import {
  FOLLOW_UP_DATE_ERROR,
  isFollowUpDateValid,
  tomorrowLocalDateOnly,
} from '../../utils/dates'
import { normalizeAdditionalDiagnoses } from '../../utils/diagnoses'

export type ConsultationFormValues = {
  chiefComplaint: string
  examinationNotes: string
  diagnosis: string
  additionalDiagnoses: string[]
  advice: string
  followUpDate: string
}

export interface ConsultationWorkspaceProps {
  patient: Patient
  vitals: Vitals
  tokenNumber?: string
  values: ConsultationFormValues
  onChange: (patch: Partial<ConsultationFormValues>) => void
  onOpenHistory: () => void
  diagnosisSuggestions?: string[]
}

export const SRI_LANKAN_PRIMARY_CARE_DIAGNOSES: string[] = [
  'Viral fever',
  'Upper respiratory tract infection (URTI)',
  'Acute pharyngitis',
  'Acute bronchitis',
  'Bronchial asthma — exacerbation',
  'Allergic rhinitis',
  'Acute gastritis',
  'Gastroenteritis',
  'Urinary tract infection',
  'Essential hypertension',
  'Type 2 diabetes mellitus — follow-up',
  'Dyslipidemia',
  'Migraine',
  'Tension-type headache',
  'Osteoarthritis — knee',
  'Low back pain — mechanical',
  'Contact dermatitis',
  'Dengue fever — suspected',
  'Ischemic heart disease — stable',
  'Anxiety / stress-related symptoms',
]

function genderLabel(gender: Patient['gender']): string {
  switch (gender) {
    case 'MALE':
      return 'M'
    case 'FEMALE':
      return 'F'
    case 'OTHER':
      return 'O'
  }
}

function VitalChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-3 py-2">
      <p className="text-xs font-semibold tracking-wider text-muted uppercase">
        {label}
      </p>
      <p className="cp-tabular mt-0.5 text-base font-semibold text-ink">
        {value}
      </p>
    </div>
  )
}

export function ConsultationWorkspace({
  patient,
  vitals,
  tokenNumber,
  values,
  onChange,
  onOpenHistory,
  diagnosisSuggestions = SRI_LANKAN_PRIMARY_CARE_DIAGNOSES,
}: ConsultationWorkspaceProps) {
  const formId = useId()
  const diagnosisListId = `${formId}-diagnosis-suggestions`
  const [isDiagnosisOpen, setIsDiagnosisOpen] = useState(false)
  const [suggestionIndex, setSuggestionIndex] = useState(-1)
  const [additionalDraft, setAdditionalDraft] = useState('')
  const [additionalError, setAdditionalError] = useState<string | null>(null)
  const diagnosisRef = useRef<HTMLInputElement>(null)
  const additionalRef = useRef<HTMLInputElement>(null)
  const blurCloseTimerRef = useRef<number | null>(null)

  const filteredSuggestions = useMemo(() => {
    const q = values.diagnosis.trim().toLowerCase()
    if (!q) {
      return diagnosisSuggestions.slice(0, 8)
    }
    return diagnosisSuggestions
      .filter((item) => item.toLowerCase().includes(q))
      .slice(0, 8)
  }, [diagnosisSuggestions, values.diagnosis])

  const closeDiagnosisSuggestions = () => {
    setIsDiagnosisOpen(false)
    setSuggestionIndex(-1)
  }

  const setAdditionalDiagnoses = (next: string[]) => {
    onChange({
      additionalDiagnoses: normalizeAdditionalDiagnoses(
        next,
        values.diagnosis,
      ),
    })
  }

  const addAdditionalDiagnosis = (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) {
      setAdditionalError('Enter a diagnosis to add')
      return
    }
    if (trimmed.length > 500) {
      setAdditionalError('Keep each diagnosis under 500 characters')
      return
    }
    const key = trimmed.toLowerCase()
    if (key === values.diagnosis.trim().toLowerCase()) {
      setAdditionalError('Already set as the primary diagnosis')
      return
    }
    if (
      values.additionalDiagnoses.some((item) => item.toLowerCase() === key)
    ) {
      setAdditionalError('Already added')
      return
    }
    if (values.additionalDiagnoses.length >= 12) {
      setAdditionalError('You can add up to 12 additional diagnoses')
      return
    }
    setAdditionalDiagnoses([...values.additionalDiagnoses, trimmed])
    setAdditionalDraft('')
    setAdditionalError(null)
    additionalRef.current?.focus()
  }

  const removeAdditionalDiagnosis = (index: number) => {
    setAdditionalDiagnoses(
      values.additionalDiagnoses.filter((_, i) => i !== index),
    )
  }

  const applySuggestion = (suggestion: string) => {
    if (blurCloseTimerRef.current !== null) {
      window.clearTimeout(blurCloseTimerRef.current)
      blurCloseTimerRef.current = null
    }
    onChange({
      diagnosis: suggestion,
      additionalDiagnoses: normalizeAdditionalDiagnoses(
        values.additionalDiagnoses,
        suggestion,
      ),
    })
    closeDiagnosisSuggestions()
    additionalRef.current?.focus()
  }

  const handleDiagnosisKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setIsDiagnosisOpen(true)
      setSuggestionIndex((prev) =>
        Math.min(prev + 1, Math.max(filteredSuggestions.length - 1, 0)),
      )
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setSuggestionIndex((prev) => Math.max(prev - 1, -1))
      return
    }
    if (event.key === 'Enter') {
      if (
        isDiagnosisOpen &&
        suggestionIndex >= 0 &&
        filteredSuggestions[suggestionIndex]
      ) {
        event.preventDefault()
        applySuggestion(filteredSuggestions[suggestionIndex])
      }
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      closeDiagnosisSuggestions()
    }
  }

  const handleAdditionalKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      addAdditionalDiagnosis(additionalDraft)
    }
  }

  const fieldClass =
    'w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20'
  const minFollowUpDate = tomorrowLocalDateOnly()
  const followUpDateInvalid =
    values.followUpDate.trim().length > 0 &&
    !isFollowUpDateValid(values.followUpDate)

  return (
    <section className="space-y-4" aria-label="Consultation workspace">
      <header className="cp-card px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {tokenNumber ? (
                <span className="inline-flex rounded-xl border border-accent bg-accent px-2.5 py-1 font-mono text-sm font-semibold text-white dark:text-slate-950">
                  {tokenNumber}
                </span>
              ) : null}
              <h1 className="truncate text-lg font-semibold text-ink">
                {patient.fullName}
              </h1>
              <span className="text-sm text-muted">
                {patient.age}y · {genderLabel(patient.gender)}
              </span>
              <span className="font-mono text-xs text-muted">
                {patient.clinicPatientCode}
              </span>
            </div>
            <p className="text-xs text-muted tabular-nums">
              {patient.phone}
              {patient.nic ? ` · NIC ${patient.nic}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3.5 py-2 text-sm font-medium text-ink-secondary hover:bg-canvas"
          >
            <History className="h-4 w-4" aria-hidden="true" />
            Patient history
          </button>
        </div>
      </header>

      {(patient.allergies.length > 0 || patient.chronicConditions.length > 0) && (
        <div className="space-y-2" role="alert">
          {patient.allergies.length > 0 ? (
            <div className="rounded-md border border-red-500 bg-red-50 px-3 py-2">
              <p className="text-sm font-semibold tracking-wide text-red-900 uppercase">
                Allergies
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {patient.allergies.map((allergy) => (
                  <span
                    key={allergy}
                    className="inline-flex rounded border border-red-400 bg-surface px-2 py-1 text-sm font-semibold text-red-900"
                  >
                    {allergy}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          {patient.chronicConditions.length > 0 ? (
            <div className="rounded-md border border-orange-400 bg-orange-50 px-3 py-2">
              <p className="text-sm font-semibold tracking-wide text-orange-950 uppercase">
                Chronic conditions
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {patient.chronicConditions.map((condition) => (
                  <span
                    key={condition}
                    className="inline-flex rounded border border-orange-400 bg-surface px-2 py-1 text-sm font-medium text-orange-950"
                  >
                    {condition}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}

      <div
        className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-canvas p-3 sm:grid-cols-5"
        aria-label="Recorded vitals"
      >
        <VitalChip label="BP" value={vitals.bp || '—'} />
        <VitalChip
          label="Pulse"
          value={vitals.pulse ? `${vitals.pulse} bpm` : '—'}
        />
        <VitalChip
          label="Weight"
          value={vitals.weightKg ? `${vitals.weightKg} kg` : '—'}
        />
        <VitalChip
          label="Temp"
          value={vitals.tempC ? `${vitals.tempC}°C` : '—'}
        />
        <VitalChip
          label="Blood Sugar"
          value={vitals.bloodSugar || '—'}
        />
      </div>

      <form
        className="space-y-3 rounded-lg border border-border bg-surface p-4 shadow-sm"
        onSubmit={(event) => event.preventDefault()}
      >
        <p className="text-sm text-muted">
          Tab through fields · Enter applies a highlighted primary diagnosis ·
          Add extra diagnoses as chips
        </p>

        <div>
          <label
            htmlFor={`${formId}-complaint`}
            className="mb-1 block text-sm font-medium text-ink-secondary"
          >
            Chief complaint
          </label>
          <input
            id={`${formId}-complaint`}
            name="chiefComplaint"
            value={values.chiefComplaint}
            onChange={(event) =>
              onChange({ chiefComplaint: event.target.value })
            }
            className={fieldClass}
            autoComplete="off"
          />
        </div>

        <div>
          <label
            htmlFor={`${formId}-exam`}
            className="mb-1 block text-sm font-medium text-ink-secondary"
          >
            Examination notes
          </label>
          <textarea
            id={`${formId}-exam`}
            name="examinationNotes"
            rows={3}
            value={values.examinationNotes}
            onChange={(event) =>
              onChange({ examinationNotes: event.target.value })
            }
            className={fieldClass}
          />
        </div>

        <div className="relative">
          <label
            htmlFor={`${formId}-diagnosis`}
            className="mb-1 block text-sm font-medium text-ink-secondary"
          >
            Primary diagnosis
          </label>
          <input
            ref={diagnosisRef}
            id={`${formId}-diagnosis`}
            name="diagnosis"
            role="combobox"
            aria-autocomplete="list"
            aria-controls={diagnosisListId}
            aria-expanded={isDiagnosisOpen && filteredSuggestions.length > 0}
            value={values.diagnosis}
            onChange={(event) => {
              setSuggestionIndex(-1)
              setIsDiagnosisOpen(true)
              const nextPrimary = event.target.value
              onChange({
                diagnosis: nextPrimary,
                additionalDiagnoses: normalizeAdditionalDiagnoses(
                  values.additionalDiagnoses,
                  nextPrimary,
                ),
              })
            }}
            onFocus={() => {
              if (blurCloseTimerRef.current !== null) {
                window.clearTimeout(blurCloseTimerRef.current)
                blurCloseTimerRef.current = null
              }
              setIsDiagnosisOpen(true)
            }}
            onKeyDown={handleDiagnosisKeyDown}
            onBlur={() => {
              blurCloseTimerRef.current = window.setTimeout(() => {
                closeDiagnosisSuggestions()
                blurCloseTimerRef.current = null
              }, 120)
            }}
            className={fieldClass}
            autoComplete="off"
            placeholder="Type or pick a primary-care suggestion…"
          />
          {isDiagnosisOpen && filteredSuggestions.length > 0 ? (
            <ul
              id={diagnosisListId}
              role="listbox"
              className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-border bg-surface shadow-lg"
            >
              {filteredSuggestions.map((suggestion, index) => (
                <li
                  key={suggestion}
                  role="option"
                  aria-selected={index === suggestionIndex}
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    className={`block w-full px-3 py-2 text-left text-sm ${
                      index === suggestionIndex
                        ? 'bg-accent text-white dark:text-gray-950'
                        : 'text-ink hover:bg-canvas'
                    }`}
                    onMouseDown={(event) => {
                      event.preventDefault()
                      applySuggestion(suggestion)
                    }}
                  >
                    {suggestion}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div>
          <label
            htmlFor={`${formId}-additional-diagnosis`}
            className="mb-1 block text-sm font-medium text-ink-secondary"
          >
            Additional diagnoses
          </label>
          {values.additionalDiagnoses.length > 0 ? (
            <div
              className="mb-2 flex flex-wrap gap-1.5"
              aria-label="Additional diagnoses list"
            >
              {values.additionalDiagnoses.map((item, index) => (
                <span
                  key={`${item}-${index}`}
                  className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-canvas px-2 py-1 text-sm text-ink"
                >
                  <span className="truncate">{item}</span>
                  <button
                    type="button"
                    onClick={() => removeAdditionalDiagnosis(index)}
                    className="inline-flex rounded p-0.5 text-muted hover:bg-surface hover:text-ink"
                    aria-label={`Remove ${item}`}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="mb-2 text-xs text-muted">
              Optional — add comorbidities or secondary findings as chips
            </p>
          )}
          <div className="flex gap-2">
            <input
              ref={additionalRef}
              id={`${formId}-additional-diagnosis`}
              name="additionalDiagnosis"
              value={additionalDraft}
              onChange={(event) => {
                setAdditionalDraft(event.target.value)
                if (additionalError) {
                  setAdditionalError(null)
                }
              }}
              onKeyDown={handleAdditionalKeyDown}
              className={fieldClass}
              autoComplete="off"
              placeholder="e.g. Essential hypertension"
            />
            <button
              type="button"
              onClick={() => addAdditionalDiagnosis(additionalDraft)}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border-strong bg-surface px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-canvas"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add
            </button>
          </div>
          {additionalError ? (
            <p className="mt-1 text-xs text-red-700" role="alert">
              {additionalError}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor={`${formId}-advice`}
            className="mb-1 block text-sm font-medium text-ink-secondary"
          >
            Clinical advice
          </label>
          <textarea
            id={`${formId}-advice`}
            name="advice"
            rows={2}
            value={values.advice}
            onChange={(event) => onChange({ advice: event.target.value })}
            className={fieldClass}
          />
        </div>

        <div>
          <label
            htmlFor={`${formId}-follow-up`}
            className="mb-1 block text-sm font-medium text-ink-secondary"
          >
            Follow-up date
          </label>
          <input
            id={`${formId}-follow-up`}
            name="followUpDate"
            type="date"
            min={minFollowUpDate}
            value={values.followUpDate}
            onChange={(event) =>
              onChange({ followUpDate: event.target.value })
            }
            aria-invalid={followUpDateInvalid}
            aria-describedby={
              followUpDateInvalid ? `${formId}-follow-up-error` : undefined
            }
            className={
              followUpDateInvalid
                ? `${fieldClass} border-red-500 focus:border-red-500 focus:ring-red-500/20`
                : fieldClass
            }
          />
          {followUpDateInvalid ? (
            <p
              id={`${formId}-follow-up-error`}
              className="mt-1 text-xs text-red-700"
              role="alert"
            >
              {FOLLOW_UP_DATE_ERROR}
            </p>
          ) : (
            <p className="mt-1 text-xs text-muted">
              Defaults to tomorrow · past dates and today are not allowed
            </p>
          )}
        </div>
      </form>
    </section>
  )
}

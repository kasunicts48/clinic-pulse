import { Pencil, X } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import type { Patient, VisitRecord, Vitals } from '../../types/clinic'
import {
  ALLERGY_SUGGESTIONS,
  CHRONIC_CONDITION_SUGGESTIONS,
  uniqueClinicalTags,
} from '../../utils/clinicalFactorSuggestions'
import { SuggestChipField } from '../ui/SuggestChipField'

export interface PatientHistoryDrawerProps {
  open: boolean
  patient: Patient | null
  onClose: () => void
  /** When true, doctor/admin can edit allergies & chronic conditions. */
  canEditClinicalFactors?: boolean
  isSavingClinicalFactors?: boolean
  clinicalFactorsError?: string | null
  onSaveClinicalFactors?: (input: {
    allergies: string[]
    chronicConditions: string[]
  }) => void
}

function genderLabel(gender: Patient['gender']): string {
  switch (gender) {
    case 'MALE':
      return 'Male'
    case 'FEMALE':
      return 'Female'
    case 'OTHER':
      return 'Other'
  }
}

function formatVitals(vitals: Vitals): string {
  const parts: string[] = []
  if (vitals.bp) {
    parts.push(`BP ${vitals.bp}`)
  }
  if (vitals.pulse) {
    parts.push(`Pulse ${vitals.pulse} bpm`)
  }
  if (vitals.weightKg) {
    parts.push(`Weight ${vitals.weightKg} kg`)
  }
  if (vitals.tempC) {
    parts.push(`Temp ${vitals.tempC}°C`)
  }
  if (vitals.bloodSugar) {
    parts.push(`BS ${vitals.bloodSugar}`)
  }
  return parts.length > 0 ? parts.join(' · ') : 'No vitals recorded'
}

function sortByVisitDateDesc(visits: VisitRecord[]): VisitRecord[] {
  return [...visits].sort((a, b) => b.visitDate.localeCompare(a.visitDate))
}

export function PatientHistoryDrawer({
  open,
  patient,
  onClose,
  canEditClinicalFactors = false,
  isSavingClinicalFactors = false,
  clinicalFactorsError = null,
  onSaveClinicalFactors,
}: PatientHistoryDrawerProps) {
  const titleId = useId()
  const [editingFactors, setEditingFactors] = useState(false)
  const [allergyDraft, setAllergyDraft] = useState<string[]>([])
  const [chronicDraft, setChronicDraft] = useState<string[]>([])

  useEffect(() => {
    if (!open) {
      return
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (editingFactors) {
          setEditingFactors(false)
          return
        }
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose, editingFactors])

  useEffect(() => {
    if (!open || !patient) {
      setEditingFactors(false)
      return
    }
    setAllergyDraft(patient.allergies)
    setChronicDraft(patient.chronicConditions)
    setEditingFactors(false)
  }, [open, patient])

  const visits = useMemo(
    () => (patient ? sortByVisitDateDesc(patient.visitHistory) : []),
    [patient],
  )

  if (!open || !patient) {
    return null
  }

  const hasAllergies = patient.allergies.length > 0
  const hasChronic = patient.chronicConditions.length > 0

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="presentation">
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label="Close patient history drawer"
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
            <h2 id={titleId} className="truncate text-base font-semibold text-ink">
              {patient.fullName}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-muted">
              {patient.clinicPatientCode}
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

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          <section aria-label="Demographics" className="space-y-1.5 text-sm text-ink-secondary">
            <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">
              Demographics
            </h3>
            <p>
              {patient.age}y · {genderLabel(patient.gender)}
              {patient.dob ? ` · DOB ${patient.dob}` : null}
            </p>
            <p className="tabular-nums">{patient.phone}</p>
            {patient.nic ? (
              <p>
                NIC <span className="font-mono">{patient.nic}</span>
              </p>
            ) : null}
            <p className="text-muted">{patient.address}</p>
          </section>

          <section
            className="space-y-2 rounded-md border border-red-300 bg-red-50 px-3 py-2.5 dark:border-red-800 dark:bg-red-950/30"
            aria-label="Allergy and chronic condition summary"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold tracking-wide text-red-900 uppercase dark:text-red-100">
                Risk summary
              </h3>
              {canEditClinicalFactors && !editingFactors ? (
                <button
                  type="button"
                  className="cp-btn !min-h-7 !px-2 !py-1 text-xs"
                  onClick={() => {
                    setAllergyDraft(patient.allergies)
                    setChronicDraft(patient.chronicConditions)
                    setEditingFactors(true)
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </button>
              ) : null}
            </div>

            {editingFactors ? (
              <div className="space-y-3 rounded-md border border-border bg-surface p-3">
                <SuggestChipField
                  id="history-edit-allergies"
                  label="Known allergies"
                  values={allergyDraft}
                  suggestions={ALLERGY_SUGGESTIONS}
                  tone="allergy"
                  disabled={isSavingClinicalFactors}
                  placeholder="Search penicillin, sulfa, NSAID…"
                  onChange={setAllergyDraft}
                />
                <SuggestChipField
                  id="history-edit-chronic"
                  label="Chronic conditions"
                  values={chronicDraft}
                  suggestions={CHRONIC_CONDITION_SUGGESTIONS}
                  tone="chronic"
                  disabled={isSavingClinicalFactors}
                  placeholder="Search hypertension, asthma, diabetes…"
                  onChange={setChronicDraft}
                />
                {clinicalFactorsError ? (
                  <p className="text-xs text-danger">{clinicalFactorsError}</p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="cp-btn"
                    disabled={isSavingClinicalFactors}
                    onClick={() => {
                      setAllergyDraft(patient.allergies)
                      setChronicDraft(patient.chronicConditions)
                      setEditingFactors(false)
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="cp-btn-primary"
                    disabled={isSavingClinicalFactors || !onSaveClinicalFactors}
                    onClick={() => {
                      onSaveClinicalFactors?.({
                        allergies: uniqueClinicalTags(allergyDraft),
                        chronicConditions: uniqueClinicalTags(chronicDraft),
                      })
                    }}
                  >
                    {isSavingClinicalFactors ? 'Saving…' : 'Save factors'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {hasAllergies ? (
                  <div className="flex flex-wrap gap-1.5">
                    {patient.allergies.map((allergy) => (
                      <span
                        key={allergy}
                        className="inline-flex rounded border border-red-400 bg-surface px-1.5 py-0.5 text-xs font-semibold text-red-900 dark:border-red-700 dark:text-red-100"
                      >
                        Allergy: {allergy}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-red-800/80 dark:text-red-200/80">
                    No known allergies on file.
                  </p>
                )}
                {hasChronic ? (
                  <div className="flex flex-wrap gap-1.5">
                    {patient.chronicConditions.map((condition) => (
                      <span
                        key={condition}
                        className="inline-flex rounded border border-orange-400 bg-orange-50 px-1.5 py-0.5 text-xs font-medium text-orange-950 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-100"
                      >
                        {condition}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-red-800/80 dark:text-red-200/80">
                    No chronic conditions on file.
                  </p>
                )}
              </>
            )}
          </section>

          <section aria-label="Visit history" className="space-y-3">
            <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">
              Visit history ({visits.length})
            </h3>
            {visits.length === 0 ? (
              <p className="text-sm text-muted">No past visits recorded.</p>
            ) : (
              <ol className="space-y-3">
                {visits.map((visit) => (
                  <li
                    key={visit.id}
                    className="rounded-md border border-border bg-canvas px-3 py-2.5"
                  >
                    <p className="text-base font-semibold text-ink">
                      {visit.visitDate}
                    </p>
                    <dl className="mt-2 space-y-1.5 text-xs text-ink-secondary">
                      <div>
                        <dt className="font-medium text-muted">Chief complaint</dt>
                        <dd>{visit.chiefComplaint}</dd>
                      </div>
                      <div>
                        <dt className="font-medium text-muted">Vitals</dt>
                        <dd>{formatVitals(visit.vitals)}</dd>
                      </div>
                      <div>
                        <dt className="font-medium text-muted">
                          Primary diagnosis
                        </dt>
                        <dd>{visit.diagnosis || '—'}</dd>
                      </div>
                      {(visit.additionalDiagnoses?.length ?? 0) > 0 ? (
                        <div>
                          <dt className="font-medium text-muted">
                            Additional diagnoses
                          </dt>
                          <dd>
                            <ul className="mt-1 flex flex-wrap gap-1.5">
                              {visit.additionalDiagnoses.map((item) => (
                                <li
                                  key={item}
                                  className="inline-flex rounded border border-border bg-canvas px-2 py-0.5 text-xs text-ink"
                                >
                                  {item}
                                </li>
                              ))}
                            </ul>
                          </dd>
                        </div>
                      ) : null}
                      <div>
                        <dt className="font-medium text-muted">Clinical notes</dt>
                        <dd>{visit.clinicalNotes}</dd>
                      </div>
                      <div>
                        <dt className="font-medium text-muted">Prescriptions</dt>
                        <dd>
                          {visit.prescriptionsSummary.length > 0 ? (
                            <ul className="mt-1 list-disc space-y-0.5 pl-4">
                              {visit.prescriptionsSummary.map((rx) => (
                                <li key={rx}>{rx}</li>
                              ))}
                            </ul>
                          ) : (
                            'None recorded'
                          )}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </aside>
    </div>
  )
}

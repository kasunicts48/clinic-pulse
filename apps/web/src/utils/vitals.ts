import type { Patient, QueueEntry, Vitals } from '../types/clinic'
import {
  DEFAULT_BLOOD_SUGAR_UNIT,
  parseBloodSugar,
  type BloodSugarUnit,
} from './bloodSugar'

export type VitalsFormFields = {
  bp: string
  pulse: string
  weightKg: string
  tempC: string
  bloodSugar: string
  bloodSugarUnit: BloodSugarUnit
}

export const EMPTY_VITALS_FORM: VitalsFormFields = {
  bp: '',
  pulse: '',
  weightKg: '',
  tempC: '',
  bloodSugar: '',
  bloodSugarUnit: DEFAULT_BLOOD_SUGAR_UNIT,
}

export function hasRecordedVitals(vitals: Vitals): boolean {
  return Boolean(
    vitals.bp?.trim() ||
      vitals.pulse > 0 ||
      vitals.weightKg > 0 ||
      vitals.tempC > 0 ||
      vitals.bloodSugar?.trim(),
  )
}

export function vitalsToFormFields(vitals: Vitals): VitalsFormFields {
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

/** Most recent visit that has any recorded vitals. */
export function latestVitalsFromPatient(patient: Patient): Vitals | null {
  const visits = [...patient.visitHistory].sort((a, b) =>
    b.visitDate.localeCompare(a.visitDate),
  )
  for (const visit of visits) {
    if (hasRecordedVitals(visit.vitals)) {
      return visit.vitals
    }
  }
  return null
}

/**
 * Prefer patient visit history; fall back to the newest queue entry vitals
 * for this patient (covers same-day completed visits).
 */
export function resolvePreviousVitals(
  patient: Patient,
  queueEntries: QueueEntry[] = [],
): Vitals | null {
  const fromVisits = latestVitalsFromPatient(patient)
  if (fromVisits) {
    return fromVisits
  }

  const fromQueue = [...queueEntries]
    .filter(
      (entry) =>
        entry.patientId === patient.id && hasRecordedVitals(entry.vitals),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  return fromQueue[0]?.vitals ?? null
}

import type { QueryClient } from '@tanstack/react-query'
import type { Patient, QueueEntry, QueueStatus, Vitals } from '../types/clinic'
import type { UpdatePatientInput } from '../types/clinicApi'

function todayQueueKey(tenantId: string) {
  return ['queue', tenantId, 'today'] as const
}

export function patchTodayQueueEntry(
  queryClient: QueryClient,
  tenantId: string,
  queueEntryId: string,
  patch: Partial<QueueEntry> | ((entry: QueueEntry) => QueueEntry),
): void {
  queryClient.setQueryData<QueueEntry[]>(todayQueueKey(tenantId), (current) => {
    if (!current) return current
    return current.map((entry) => {
      if (entry.id !== queueEntryId) return entry
      if (typeof patch === 'function') return patch(entry)
      return { ...entry, ...patch }
    })
  })
}

export function patchTodayQueueVitals(
  queryClient: QueryClient,
  tenantId: string,
  queueEntryId: string,
  vitals: Vitals,
): void {
  patchTodayQueueEntry(queryClient, tenantId, queueEntryId, (entry) => ({
    ...entry,
    vitals,
  }))
}

export function patchTodayQueueStatus(
  queryClient: QueryClient,
  tenantId: string,
  queueEntryId: string,
  status: QueueStatus,
): void {
  patchTodayQueueEntry(queryClient, tenantId, queueEntryId, { status })
}

function normalizePatientPatch(patch: UpdatePatientInput): Partial<Patient> {
  const next: Partial<Patient> = {}
  if (patch.fullName !== undefined) next.fullName = patch.fullName
  if (patch.nic !== undefined) next.nic = patch.nic ?? undefined
  if (patch.dob !== undefined) next.dob = patch.dob ?? undefined
  if (patch.age !== undefined) next.age = patch.age
  if (patch.gender !== undefined) next.gender = patch.gender
  if (patch.phone !== undefined) next.phone = patch.phone
  if (patch.address !== undefined) next.address = patch.address
  if (patch.allergies !== undefined) next.allergies = patch.allergies
  if (patch.chronicConditions !== undefined) {
    next.chronicConditions = patch.chronicConditions
  }
  return next
}

export function patchPatientInCaches(
  queryClient: QueryClient,
  tenantId: string,
  patientId: string,
  patch: UpdatePatientInput,
): void {
  const normalized = normalizePatientPatch(patch)
  queryClient.setQueryData<{ patient: Patient } | undefined>(
    ['patient-profile', tenantId, patientId],
    (current) => {
      if (!current?.patient) return current
      return {
        ...current,
        patient: { ...current.patient, ...normalized },
      }
    },
  )

  queryClient.setQueryData<QueueEntry[]>(todayQueueKey(tenantId), (current) => {
    if (!current) return current
    return current.map((entry) => {
      if (entry.patientId !== patientId) return entry
      return {
        ...entry,
        patient: { ...entry.patient, ...normalized },
      }
    })
  })
}

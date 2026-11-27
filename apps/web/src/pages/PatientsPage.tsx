import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { EditPatientDrawer } from '../components/patients/EditPatientDrawer'
import { PatientProfilePanel } from '../components/patients/PatientProfilePanel'
import {
  AddToQueueModal,
  type AddToQueuePayload,
} from '../components/queue/AddToQueueModal'
import {
  RegisterPatientDrawer,
  type RegisterPatientPayload,
} from '../components/queue/RegisterPatientDrawer'
import { StatusBanner, type StatusTone } from '../components/ui/StatusBanner'
import { useAuth } from '../hooks/useAuth'
import {
  isAssistantEffectiveRole,
  useRolePreview,
} from '../hooks/useRolePreview'
import { getActiveTenantId } from '../services/authService'
import {
  addToQueue,
  getPatientProfile,
  listPatients,
  registerPatient,
  updatePatient,
} from '../services/clinicService'
import type { Patient } from '../types/clinic'
import type { UpdatePatientInput } from '../types/clinicApi'
import { toUserFacingMessage } from '../utils/userFacingError'

const PAGE_SIZE = 20

export function PatientsPage() {
  const queryClient = useQueryClient()
  const { session } = useAuth()
  const { sessionRole, effectiveRole } = useRolePreview()
  const TENANT_ID = getActiveTenantId()
  const canEditClinicalFactors =
    (sessionRole === 'CLINIC_DOCTOR' || sessionRole === 'SUPER_ADMIN') &&
    !isAssistantEffectiveRole(effectiveRole)

  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [isRegisterOpen, setIsRegisterOpen] = useState(false)
  const [queuePatient, setQueuePatient] = useState<Patient | null>(null)
  const [editPatient, setEditPatient] = useState<Patient | null>(null)
  const [editError, setEditError] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState(
    'Clinic patient directory — search, open profile, add to queue.',
  )
  const [statusTone, setStatusTone] = useState<StatusTone>('neutral')

  const setStatus = (message: string, tone: StatusTone = 'neutral') => {
    setStatusMessage(message)
    setStatusTone(tone)
  }

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedQuery(query.trim())
      setPage(1)
    }, 200)
    return () => window.clearTimeout(handle)
  }, [query])

  const hideRevenue = useMemo(() => {
    if (!isAssistantEffectiveRole(effectiveRole)) return false
    // Doctor previewing as assistant: show the restricted view.
    if (sessionRole !== 'CLINIC_ASSISTANT') return true
    return session?.user.restrictRevenue !== false
  }, [effectiveRole, session?.user.restrictRevenue, sessionRole])

  const directoryQuery = useQuery({
    queryKey: ['patients-directory', TENANT_ID, debouncedQuery, page],
    queryFn: () =>
      listPatients(TENANT_ID, {
        q: debouncedQuery || undefined,
        page,
        pageSize: PAGE_SIZE,
      }),
  })

  const profileQuery = useQuery({
    queryKey: ['patient-profile', TENANT_ID, selectedId],
    queryFn: () => getPatientProfile(TENANT_ID, selectedId!),
    enabled: Boolean(selectedId),
  })

  const items = directoryQuery.data?.items ?? []
  const total = directoryQuery.data?.total ?? 0
  const pageSize = directoryQuery.data?.pageSize ?? PAGE_SIZE
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  useEffect(() => {
    if (!selectedId && items.length > 0) {
      setSelectedId(items[0].id)
      return
    }
    if (
      selectedId &&
      items.length > 0 &&
      !items.some((row) => row.id === selectedId)
    ) {
      setSelectedId(items[0].id)
    }
  }, [items, selectedId])

  const registerMutation = useMutation({
    mutationFn: (payload: RegisterPatientPayload) =>
      registerPatient(TENANT_ID, payload),
    onSuccess: async (patient) => {
      setIsRegisterOpen(false)
      await queryClient.invalidateQueries({
        queryKey: ['patients-directory', TENANT_ID],
      })
      setSelectedId(patient.id)
      setStatus(
        `Registered ${patient.fullName} (${patient.clinicPatientCode}).`,
        'success',
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't register the patient."),
        'error',
      )
    },
  })

  const addToQueueMutation = useMutation({
    mutationFn: (payload: AddToQueuePayload) => addToQueue(TENANT_ID, payload),
    onSuccess: async (entry) => {
      setQueuePatient(null)
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['patient-profile', TENANT_ID, entry.patientId],
        }),
        queryClient.invalidateQueries({ queryKey: ['queue', TENANT_ID] }),
      ])
      setStatus(
        `Added ${entry.patient.fullName} as ${entry.tokenNumber}.`,
        'success',
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't add the patient to today’s queue."),
        'error',
      )
    },
  })

  const editPatientMutation = useMutation({
    mutationFn: (input: { patientId: string; patch: UpdatePatientInput }) =>
      updatePatient(TENANT_ID, input.patientId, input.patch),
    onSuccess: async (patient) => {
      setEditError(null)
      setEditPatient(null)
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['patient-profile', TENANT_ID, patient.id],
        }),
        queryClient.invalidateQueries({
          queryKey: ['patients-directory', TENANT_ID],
        }),
        queryClient.invalidateQueries({ queryKey: ['queue', TENANT_ID] }),
      ])
      setStatus(`Updated ${patient.fullName}.`, 'success')
    },
    onError: (error: unknown) => {
      setEditError(toUserFacingMessage(error, "Couldn't update the patient."))
    },
  })

  const selectedPatient =
    profileQuery.data?.patient ??
    items.find((row) => row.id === selectedId) ??
    null

  return (
    <div className="cp-page">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="cp-section-sub">
            Search by name, phone, NIC, or clinic patient ID. Open a profile for
            history, billing, and queue actions.
          </p>
        </div>
        <button
          type="button"
          className="cp-btn-primary"
          onClick={() => setIsRegisterOpen(true)}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Register patient
        </button>
      </div>

      <StatusBanner message={statusMessage} tone={statusTone} />

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.25fr)]">
        <section className="cp-card min-w-0">
          <div className="border-b border-border px-4 py-3">
            <label className="relative block">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="cp-input w-full pl-9"
                placeholder="Search name, phone, NIC, patient ID…"
                aria-label="Search patients"
              />
            </label>
            <p className="mt-2 text-xs text-muted">
              {directoryQuery.isLoading
                ? 'Loading…'
                : `${total} patient${total === 1 ? '' : 's'}`}
            </p>
          </div>

          {directoryQuery.isLoading ? (
            <p className="px-4 py-6 text-sm text-muted">Loading directory…</p>
          ) : null}
          {directoryQuery.error ? (
            <p className="px-4 py-6 text-sm text-danger">
              {toUserFacingMessage(
                directoryQuery.error,
                "Couldn't load patients.",
              )}
            </p>
          ) : null}
          {!directoryQuery.isLoading && items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted">
              No patients match this search. Register a new patient to get
              started.
            </p>
          ) : null}

          <ul className="divide-y divide-border">
            {items.map((patient) => {
              const active = patient.id === selectedId
              const lastVisit = patient.visitHistory[0]?.visitDate
              return (
                <li key={patient.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(patient.id)}
                    className={`w-full px-4 py-3 text-left transition ${
                      active ? 'bg-accent/10' : 'hover:bg-surface-muted/70'
                    }`}
                    aria-pressed={active}
                  >
                    <span className="block truncate text-sm font-semibold text-ink">
                      {patient.fullName}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted">
                      {patient.clinicPatientCode} · {patient.phone}
                      {patient.nic ? ` · ${patient.nic}` : ''}
                    </span>
                    <span className="mt-1 block text-xs text-ink-secondary">
                      {lastVisit
                        ? `Last visit ${lastVisit}`
                        : 'No visits yet'}
                      {patient.allergies.length > 0
                        ? ` · ${patient.allergies.length} allerg${
                            patient.allergies.length === 1 ? 'y' : 'ies'
                          }`
                        : ''}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>

          {totalPages > 1 ? (
            <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3">
              <button
                type="button"
                className="cp-btn"
                disabled={page <= 1 || directoryQuery.isFetching}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </button>
              <p className="text-xs text-muted tabular-nums">
                Page {page} of {totalPages}
              </p>
              <button
                type="button"
                className="cp-btn"
                disabled={page >= totalPages || directoryQuery.isFetching}
                onClick={() =>
                  setPage((current) => Math.min(totalPages, current + 1))
                }
              >
                Next
              </button>
            </div>
          ) : null}
        </section>

        <section className="cp-card cp-card-pad min-w-0 overflow-x-hidden">
          {!selectedId ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-ink">
                Select a patient from the directory
              </p>
              <p className="mt-1 text-sm text-muted">
                Profiles show demographics, clinical alerts, visits, and bills.
              </p>
            </div>
          ) : profileQuery.isLoading ? (
            <p className="text-sm text-muted">Loading profile…</p>
          ) : profileQuery.error ? (
            <p className="text-sm text-danger">
              {toUserFacingMessage(
                profileQuery.error,
                "Couldn't load patient profile.",
              )}
            </p>
          ) : profileQuery.data ? (
            <PatientProfilePanel
              patient={profileQuery.data.patient}
              todayQueueEntry={profileQuery.data.todayQueueEntry}
              recentBills={profileQuery.data.recentBills}
              hideRevenue={hideRevenue}
              onAddToQueue={() => setQueuePatient(profileQuery.data.patient)}
              onEditPatient={() => {
                setEditError(null)
                setEditPatient(profileQuery.data.patient)
              }}
              onPrint={() => {
                window.print()
              }}
            />
          ) : selectedPatient ? (
            <p className="text-sm text-muted">Loading profile…</p>
          ) : null}
        </section>
      </div>

      <RegisterPatientDrawer
        open={isRegisterOpen}
        isSubmitting={registerMutation.isPending}
        onClose={() => {
          if (registerMutation.isPending) {
            return
          }
          setIsRegisterOpen(false)
        }}
        onRegister={(payload) => registerMutation.mutate(payload)}
      />

      <AddToQueueModal
        open={queuePatient !== null}
        patient={queuePatient}
        isSubmitting={addToQueueMutation.isPending}
        onClose={() => {
          if (addToQueueMutation.isPending) {
            return
          }
          setQueuePatient(null)
        }}
        onConfirm={(payload) => addToQueueMutation.mutate(payload)}
      />

      <EditPatientDrawer
        open={editPatient !== null}
        patient={editPatient}
        canEditClinicalFactors={canEditClinicalFactors}
        isSubmitting={editPatientMutation.isPending}
        errorMessage={editError}
        onClose={() => {
          if (editPatientMutation.isPending) {
            return
          }
          setEditPatient(null)
          setEditError(null)
        }}
        onSave={(patch) => {
          if (!editPatient) {
            return
          }
          setEditError(null)
          editPatientMutation.mutate({
            patientId: editPatient.id,
            patch,
          })
        }}
      />
    </div>
  )
}

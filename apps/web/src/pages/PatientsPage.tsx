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
import { useAuth } from '../hooks/useAuth'
import { useConfirm } from '../hooks/useConfirm'
import {
  isAssistantEffectiveRole,
  useRolePreview,
} from '../hooks/useRolePreview'
import { getActiveTenantId } from '../services/authService'
import {
  activatePatient,
  addToQueue,
  deactivatePatient,
  getPatientProfile,
  listPatients,
  registerPatient,
  updatePatient,
} from '../services/clinicService'
import { mutateOrEnqueue } from '../services/offlineSyncService'
import type { Patient } from '../types/clinic'
import type { UpdatePatientInput } from '../types/clinicApi'
import { notifyStatus as setStatus } from '../utils/notify'
import { patchPatientInCaches } from '../utils/offlineOptimisticCache'
import { toUserFacingMessage } from '../utils/userFacingError'
import {
  SkeletonInline,
  SkeletonList,
  SkeletonProfile,
} from '../components/ui/Skeleton'

const PAGE_SIZE = 20

export function PatientsPage() {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const { session } = useAuth()
  const { sessionRole, effectiveRole } = useRolePreview()
  const TENANT_ID = getActiveTenantId()
  const canEditClinicalFactors =
    (sessionRole === 'CLINIC_DOCTOR' || sessionRole === 'SUPER_ADMIN') &&
    !isAssistantEffectiveRole(effectiveRole)

  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [page, setPage] = useState(1)
  const [showArchived, setShowArchived] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [isRegisterOpen, setIsRegisterOpen] = useState(false)
  const [queuePatient, setQueuePatient] = useState<Patient | null>(null)
  const [editPatient, setEditPatient] = useState<Patient | null>(null)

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
    queryKey: [
      'patients-directory',
      TENANT_ID,
      debouncedQuery,
      page,
      showArchived,
    ],
    queryFn: () =>
      listPatients(TENANT_ID, {
        q: debouncedQuery || undefined,
        page,
        pageSize: PAGE_SIZE,
        includeInactive: showArchived,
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
      mutateOrEnqueue({
        tenantId: TENANT_ID,
        payload: { opType: 'registerPatient', input: payload },
        execute: () => registerPatient(TENANT_ID, payload),
      }),
    onSuccess: async (result, payload) => {
      setIsRegisterOpen(false)
      await queryClient.invalidateQueries({
        queryKey: ['patients-directory', TENANT_ID],
      })
      if (result.outcome === 'queued') {
        setStatus(
          'Patient saved offline',
          'success',
          `${payload.fullName} will sync when you are back online.`,
        )
        return
      }
      setSelectedId(result.data.id)
      setStatus(
        `Registered ${result.data.fullName} (${result.data.clinicPatientCode}).`,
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
    mutationFn: (payload: AddToQueuePayload) =>
      mutateOrEnqueue({
        tenantId: TENANT_ID,
        payload: {
          opType: 'addToQueue',
          input: payload,
          localTempId: `local_${crypto.randomUUID()}`,
        },
        execute: () => addToQueue(TENANT_ID, payload),
      }),
    onSuccess: async (result) => {
      setQueuePatient(null)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['queue', TENANT_ID] }),
        queryClient.invalidateQueries({
          queryKey: ['patients-directory', TENANT_ID],
        }),
      ])
      if (result.outcome === 'queued') {
        setStatus(
          'Added to queue offline',
          'success',
          'Waiting to sync — token will be assigned when online.',
        )
        return
      }
      const entry = result.data
      await queryClient.invalidateQueries({
        queryKey: ['patient-profile', TENANT_ID, entry.patientId],
      })
      setStatus(
        'Added to today’s queue',
        'success',
        `${entry.patient.fullName} is waiting as ${entry.tokenNumber}.`,
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't add the patient to today’s queue."),
        'error',
      )
    },
  })

  const archiveMutation = useMutation({
    mutationFn: (patientId: string) =>
      deactivatePatient(TENANT_ID, patientId),
    onSuccess: async (patient) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['patients-directory', TENANT_ID],
        }),
        queryClient.invalidateQueries({
          queryKey: ['patient-profile', TENANT_ID, patient.id],
        }),
        queryClient.invalidateQueries({ queryKey: ['queue', TENANT_ID] }),
      ])
      setStatus(
        'Patient archived',
        'success',
        `${patient.fullName} is hidden from the directory. History is kept.`,
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't archive the patient."),
        'error',
      )
    },
  })

  const restoreMutation = useMutation({
    mutationFn: (patientId: string) => activatePatient(TENANT_ID, patientId),
    onSuccess: async (patient) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['patients-directory', TENANT_ID],
        }),
        queryClient.invalidateQueries({
          queryKey: ['patient-profile', TENANT_ID, patient.id],
        }),
      ])
      setStatus(
        'Patient restored',
        'success',
        `${patient.fullName} is active in the directory again.`,
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't restore the patient."),
        'error',
      )
    },
  })

  const editPatientMutation = useMutation({
    mutationFn: (input: { patientId: string; patch: UpdatePatientInput }) =>
      mutateOrEnqueue({
        tenantId: TENANT_ID,
        payload: {
          opType: 'updatePatient',
          patientId: input.patientId,
          input: input.patch,
        },
        execute: () => updatePatient(TENANT_ID, input.patientId, input.patch),
      }),
    onSuccess: async (result, input) => {
      setEditPatient(null)
      if (result.outcome === 'queued') {
        patchPatientInCaches(queryClient, TENANT_ID, input.patientId, input.patch)
        queryClient.setQueryData(
          ['patients-directory', TENANT_ID],
          (current: unknown) => {
            if (
              !current ||
              typeof current !== 'object' ||
              !('items' in current) ||
              !Array.isArray((current as { items: unknown }).items)
            ) {
              return current
            }
            const page = current as {
              items: Array<{ id: string } & Record<string, unknown>>
            }
            return {
              ...page,
              items: page.items.map((row) =>
                row.id === input.patientId ? { ...row, ...input.patch } : row,
              ),
            }
          },
        )
        setStatus(
          'Patient saved offline',
          'success',
          'Profile changes updated locally (pending sync).',
        )
        return
      }
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['patient-profile', TENANT_ID, input.patientId],
        }),
        queryClient.invalidateQueries({
          queryKey: ['patients-directory', TENANT_ID],
        }),
        queryClient.invalidateQueries({ queryKey: ['queue', TENANT_ID] }),
      ])
      setStatus(
        'Patient updated',
        'success',
        `Saved profile changes for ${result.data.fullName}.`,
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't update the patient."),
        'error',
      )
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

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.25fr)]">
        <section className="cp-card min-w-0">
          <div className="border-b border-border cp-section-chrome">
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
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted">
                {directoryQuery.isLoading ? (
                  <SkeletonInline label="Loading patients" className="h-3 w-20" />
                ) : (
                  `${total} patient${total === 1 ? '' : 's'}`
                )}
              </p>
              <label className="inline-flex items-center gap-2 text-xs text-ink-secondary">
                <input
                  type="checkbox"
                  className="accent-accent"
                  checked={showArchived}
                  onChange={(event) => {
                    setShowArchived(event.target.checked)
                    setPage(1)
                  }}
                />
                Show archived
              </label>
            </div>
          </div>

          {directoryQuery.isLoading ? (
            <SkeletonList rows={8} label="Loading directory" />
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
                    className={`w-full cp-section-chrome text-left transition ${
                      active ? 'bg-accent/10' : 'hover:bg-surface-muted/70'
                    }`}
                    aria-pressed={active}
                  >
                    <span className="block truncate text-sm font-semibold text-ink">
                      {patient.fullName}
                      {patient.isActive === false ? (
                        <span className="ml-2 text-xs font-medium text-muted">
                          Archived
                        </span>
                      ) : null}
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
            <div className="flex items-center justify-between gap-2 border-t border-border cp-section-chrome">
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
            <SkeletonProfile label="Loading profile" />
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
              isArchiveBusy={
                archiveMutation.isPending || restoreMutation.isPending
              }
              onAddToQueue={() => setQueuePatient(profileQuery.data.patient)}
              onEditPatient={() => {
                setEditPatient(profileQuery.data.patient)
              }}
              onPrint={() => {
                window.print()
              }}
              onArchivePatient={() => {
                const patient = profileQuery.data.patient
                void (async () => {
                  const ok = await confirm({
                    title: 'Archive patient?',
                    description: `Archive ${patient.fullName}. They will be hidden from the directory and search. Visit history and bills are kept.`,
                    confirmLabel: 'Archive',
                    tone: 'danger',
                  })
                  if (!ok) return
                  archiveMutation.mutate(patient.id)
                })()
              }}
              onRestorePatient={() => {
                const patient = profileQuery.data.patient
                void (async () => {
                  const ok = await confirm({
                    title: 'Restore patient?',
                    description: `Restore ${patient.fullName} to the active directory.`,
                    confirmLabel: 'Restore',
                    tone: 'primary',
                  })
                  if (!ok) return
                  restoreMutation.mutate(patient.id)
                })()
              }}
            />
          ) : selectedPatient ? (
            <SkeletonProfile label="Loading profile" />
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
        onClose={() => {
          if (editPatientMutation.isPending) {
            return
          }
          setEditPatient(null)
        }}
        onSave={(patch) => {
          if (!editPatient) {
            return
          }
          editPatientMutation.mutate({
            patientId: editPatient.id,
            patch,
          })
        }}
      />
    </div>
  )
}

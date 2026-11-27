import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import {
  ClinicQueueHeader,
  type QueueStatusCounts,
} from '../components/queue/ClinicQueueHeader'
import {
  AddToQueueModal,
  type AddToQueuePayload,
} from '../components/queue/AddToQueueModal'
import { EditVitalsModal } from '../components/queue/EditVitalsModal'
import { LiveQueueBoard } from '../components/queue/LiveQueueBoard'
import { PatientHistoryDrawer } from '../components/queue/PatientHistoryDrawer'
import { PatientSearchPanel } from '../components/queue/PatientSearchPanel'
import {
  RegisterPatientDrawer,
  type RegisterPatientPayload,
} from '../components/queue/RegisterPatientDrawer'
import {
  addToQueue,
  getClinicProfile,
  getPatient,
  getTodayQueue,
  registerPatient,
  searchPatients,
  updatePatient,
  updateQueueStatus,
  updateQueueVitals,
} from '../services/clinicService'
import { getActiveTenantId } from '../services/authService'
import { mutateOrEnqueue } from '../services/offlineSyncService'
import { useConfirm } from '../hooks/useConfirm'
import {
  isAssistantEffectiveRole,
  useRolePreview,
} from '../hooks/useRolePreview'
import type { Patient, QueueEntry, QueueStatus, Vitals } from '../types/clinic'
import {
  queueStatusLabel,
  visitTypeLabel,
} from '../utils/displayLabels'
import { notifyStatus as setStatus } from '../utils/notify'
import {
  patchPatientInCaches,
  patchTodayQueueStatus,
  patchTodayQueueVitals,
} from '../utils/offlineOptimisticCache'
import { toUserFacingMessage } from '../utils/userFacingError'
import { resolvePreviousVitals } from '../utils/vitals'
import { isOfflineQueueStatusAllowed } from '../types/offlineSync'

const EMPTY_COUNTS: QueueStatusCounts = {
  WAITING: 0,
  IN_CONSULTATION: 0,
  READY_FOR_DISPENSING: 0,
  COMPLETED: 0,
  CANCELLED: 0,
}

function countByStatus(entries: QueueEntry[]): QueueStatusCounts {
  const counts: QueueStatusCounts = { ...EMPTY_COUNTS }
  for (const entry of entries) {
    counts[entry.status] += 1
  }
  return counts
}

export interface QueuePageProps {
  onOpenConsultation?: (queueEntryId: string) => void
  onOpenDispensing?: (queueEntryId: string) => void
}

export function QueuePage({
  onOpenConsultation,
  onOpenDispensing,
}: QueuePageProps) {
  const confirm = useConfirm()
  const { sessionRole, effectiveRole } = useRolePreview()
  const canSeeConsultation = !isAssistantEffectiveRole(effectiveRole)
  const canEditClinicalFactors =
    sessionRole === 'CLINIC_DOCTOR' || sessionRole === 'SUPER_ADMIN'
  const queryClient = useQueryClient()
  const TENANT_ID = getActiveTenantId()
  const clinicQueryKey = ['clinic', TENANT_ID] as const
  const queueQueryKey = ['queue', TENANT_ID, 'today'] as const
  const patientsSearchKey = (query: string) =>
    ['patients', TENANT_ID, 'search', query] as const
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [isRegisterOpen, setIsRegisterOpen] = useState(false)
  const [queuePatient, setQueuePatient] = useState<Patient | null>(null)
  const [historyPatient, setHistoryPatient] = useState<Patient | null>(null)
  const [vitalsEntry, setVitalsEntry] = useState<QueueEntry | null>(null)

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedQuery(query.trim())
    }, 120)
    return () => window.clearTimeout(handle)
  }, [query])

  const clinicQuery = useQuery({
    queryKey: clinicQueryKey,
    queryFn: () => getClinicProfile(TENANT_ID),
  })

  const queueQuery = useQuery({
    queryKey: queueQueryKey,
    queryFn: () => getTodayQueue(TENANT_ID),
  })

  const searchQuery = useQuery({
    queryKey: patientsSearchKey(debouncedQuery),
    queryFn: () => searchPatients(TENANT_ID, debouncedQuery),
    enabled: debouncedQuery.length > 0,
    placeholderData: (previous) => previous,
  })

  const invalidateQueue = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queueQueryKey }),
      queryClient.invalidateQueries({ queryKey: ['dispensing', TENANT_ID] }),
      queryClient.invalidateQueries({ queryKey: ['queue', TENANT_ID] }),
    ])
  }

  const registerMutation = useMutation({
    mutationFn: (payload: RegisterPatientPayload) =>
      mutateOrEnqueue({
        tenantId: TENANT_ID,
        payload: { opType: 'registerPatient', input: payload },
        execute: () => registerPatient(TENANT_ID, payload),
      }),
    onSuccess: async (result, payload) => {
      setIsRegisterOpen(false)
      await queryClient.invalidateQueries({ queryKey: ['patients', TENANT_ID] })
      if (result.outcome === 'queued') {
        setStatus(
          'Patient saved offline',
          'success',
          `${payload.fullName} will sync when you are back online.`,
        )
        return
      }
      const patient = result.data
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
        invalidateQueue(),
        queryClient.invalidateQueries({ queryKey: ['patients', TENANT_ID] }),
      ])
      if (result.outcome === 'queued') {
        setStatus(
          'Added to queue offline',
          'success',
          `Waiting to sync — token will be assigned when online.`,
        )
        return
      }
      const entry = result.data
      setStatus(
        `Added ${entry.patient.fullName} as ${entry.tokenNumber} (${visitTypeLabel(entry.visitType)}).`,
        'success',
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't add the patient to the queue."),
        'error',
      )
    },
  })

  const statusMutation = useMutation({
    mutationFn: ({
      queueEntryId,
      status,
    }: {
      queueEntryId: string
      status: QueueStatus
      tokenNumber: string
    }) => {
      if (!isOfflineQueueStatusAllowed(status)) {
        return updateQueueStatus(TENANT_ID, queueEntryId, status).then(
          (data) => ({ outcome: 'synced' as const, data }),
        )
      }
      return mutateOrEnqueue({
        tenantId: TENANT_ID,
        payload: {
          opType: 'updateQueueStatus',
          queueEntryId,
          status,
        },
        execute: () => updateQueueStatus(TENANT_ID, queueEntryId, status),
      })
    },
    onSuccess: async (result, variables) => {
      if (result.outcome === 'queued') {
        patchTodayQueueStatus(
          queryClient,
          TENANT_ID,
          variables.queueEntryId,
          variables.status,
        )
        setStatus(
          'Queue status saved offline',
          'success',
          `${variables.tokenNumber} → ${queueStatusLabel(variables.status)} (pending sync).`,
        )
        return
      }
      await invalidateQueue()
      const entry = result.data
      setStatus(
        'Queue status updated',
        'success',
        `${entry.tokenNumber} is now ${queueStatusLabel(entry.status)}.`,
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't update the queue status."),
        'error',
      )
    },
  })

  const updateClinicalFactorsMutation = useMutation({
    mutationFn: (input: {
      patientId: string
      allergies: string[]
      chronicConditions: string[]
    }) =>
      mutateOrEnqueue({
        tenantId: TENANT_ID,
        payload: {
          opType: 'updatePatient',
          patientId: input.patientId,
          input: {
            allergies: input.allergies,
            chronicConditions: input.chronicConditions,
          },
        },
        execute: () =>
          updatePatient(TENANT_ID, input.patientId, {
            allergies: input.allergies,
            chronicConditions: input.chronicConditions,
          }),
      }),
    onSuccess: async (result, input) => {
      if (result.outcome === 'queued') {
        patchPatientInCaches(queryClient, TENANT_ID, input.patientId, {
          allergies: input.allergies,
          chronicConditions: input.chronicConditions,
        })
        setHistoryPatient((prev) =>
          prev && prev.id === input.patientId
            ? {
                ...prev,
                allergies: input.allergies,
                chronicConditions: input.chronicConditions,
              }
            : prev,
        )
        setStatus(
          'Clinical factors saved offline',
          'success',
          'Allergies and chronic conditions updated locally (pending sync).',
        )
        return
      }
      await queryClient.invalidateQueries({ queryKey: queueQueryKey })
      if (debouncedQuery) {
        await queryClient.invalidateQueries({
          queryKey: patientsSearchKey(debouncedQuery),
        })
      }
      const patient = result.data
      setHistoryPatient(patient)
      setStatus(
        `Updated allergies and chronic conditions for ${patient.fullName}.`,
        'success',
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't update clinical factors."),
        'error',
      )
    },
  })

  const vitalsMutation = useMutation({
    mutationFn: ({
      queueEntryId,
      vitals,
    }: {
      queueEntryId: string
      vitals: Vitals
      tokenNumber: string
    }) =>
      mutateOrEnqueue({
        tenantId: TENANT_ID,
        payload: {
          opType: 'updateQueueVitals',
          queueEntryId,
          vitals,
        },
        execute: () => updateQueueVitals(TENANT_ID, queueEntryId, vitals),
      }),
    onSuccess: async (result, variables) => {
      setVitalsEntry(null)
      if (result.outcome === 'queued') {
        patchTodayQueueVitals(
          queryClient,
          TENANT_ID,
          variables.queueEntryId,
          variables.vitals,
        )
        setStatus(
          'Vitals saved offline',
          'success',
          `Intake vitals for ${variables.tokenNumber} updated locally (pending sync).`,
        )
        return
      }
      await Promise.all([
        invalidateQueue(),
        queryClient.invalidateQueries({ queryKey: ['patients', TENANT_ID] }),
      ])
      const entry = result.data
      setStatus(
        'Vitals saved',
        'success',
        `Intake vitals for ${entry.tokenNumber} were updated and recorded on the visit.`,
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't update vitals."),
        'error',
      )
    },
  })

  const openConsultationForEntry = (entry: QueueEntry) => {
    if (entry.status !== 'WAITING' && entry.status !== 'IN_CONSULTATION') {
      setStatus(
        `${entry.tokenNumber} is not available for consultation (status: ${queueStatusLabel(entry.status)}).`,
        'error',
      )
      return
    }
    if (entry.status === 'WAITING') {
      const otherActive = (queueQuery.data ?? []).find(
        (row) =>
          row.status === 'IN_CONSULTATION' && row.id !== entry.id,
      )
      if (otherActive) {
        setStatus(
          'Finish or park the current consultation first.',
          'error',
        )
        return
      }
      statusMutation.mutate(
        {
          queueEntryId: entry.id,
          status: 'IN_CONSULTATION',
          tokenNumber: entry.tokenNumber,
        },
        {
          onSuccess: (result) => {
            if (result.outcome === 'synced') {
              onOpenConsultation?.(result.data.id)
              return
            }
            onOpenConsultation?.(entry.id)
          },
        },
      )
      return
    }
    onOpenConsultation?.(entry.id)
  }

  const openDispensingForEntry = (entry: QueueEntry) => {
    if (entry.status !== 'READY_FOR_DISPENSING') {
      setStatus(
        'Finalize consultation first before opening Dispensing for this patient.',
        'error',
      )
      return
    }
    onOpenDispensing?.(entry.id)
  }

  const queueEntries = queueQuery.data ?? []
  const queueCounts = useMemo(() => countByStatus(queueEntries), [queueEntries])
  const addToQueueInitialVitals = useMemo(
    () =>
      queuePatient
        ? resolvePreviousVitals(queuePatient, queueEntries)
        : null,
    [queuePatient, queueEntries],
  )
  const searchResults =
    debouncedQuery.length > 0 ? (searchQuery.data ?? []) : []
  const isSearchPending =
    query.trim().length > 0 &&
    (query.trim() !== debouncedQuery || searchQuery.isFetching)

  return (
    <div className="cp-page">
      <ClinicQueueHeader
        clinicName={clinicQuery.data?.name ?? 'Loading clinic…'}
        slmcNumber={clinicQuery.data?.slmcNumber ?? '—'}
        tenantId={TENANT_ID}
        queueCounts={queueCounts}
      />

      <div className="flex flex-wrap items-center justify-end gap-2.5">
        {canSeeConsultation ? (
          <button
            type="button"
            onClick={() => {
              const active =
                queueEntries.find(
                  (entry) => entry.status === 'IN_CONSULTATION',
                ) ??
                queueEntries.find((entry) => entry.status === 'WAITING')
              if (active) {
                openConsultationForEntry(active)
              } else {
                setStatus(
                  'No waiting or in-consultation patient available.',
                  'neutral',
                )
              }
            }}
            className="cp-btn"
          >
            Open consultation
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setIsRegisterOpen(true)}
          className="cp-btn-primary"
        >
          Register patient
        </button>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <LiveQueueBoard
            entries={queueEntries}
            isLoading={queueQuery.isLoading || queueQuery.isFetching}
            onEditVitals={(entry) => {
              setVitalsEntry(entry)
            }}
            onStatusChange={(entry, status) => {
              void (async () => {
                if (status === 'CANCELLED') {
                  const ok = await confirm({
                    title: 'Cancel queue entry?',
                    description: `Cancel ${entry.tokenNumber} (${entry.patient.fullName}). This visit will be marked cancelled.`,
                    confirmLabel: 'Cancel visit',
                    tone: 'danger',
                  })
                  if (!ok) return
                }
                if (status === 'COMPLETED') {
                  const ok = await confirm({
                    title: 'Mark visit completed?',
                    description: `Mark ${entry.tokenNumber} (${entry.patient.fullName}) as completed.`,
                    confirmLabel: 'Complete',
                    tone: 'primary',
                  })
                  if (!ok) return
                }
                statusMutation.mutate({
                  queueEntryId: entry.id,
                  status,
                  tokenNumber: entry.tokenNumber,
                })
              })()
            }}
            onOpenConsultation={
              canSeeConsultation ? openConsultationForEntry : undefined
            }
            onOpenDispensing={openDispensingForEntry}
            onViewHistory={(entry) => {
              setHistoryPatient(entry.patient)
            }}
          />
        </div>
        <div className="xl:col-span-1">
          <PatientSearchPanel
            query={query}
            results={searchResults}
            isSearching={isSearchPending}
            onQueryChange={setQuery}
            onSelectHistory={setHistoryPatient}
            onAddToQueue={(patient) => {
              setQueuePatient(patient)
              // Refresh visit history so prior vitals prefill reliably.
              void getPatient(TENANT_ID, patient.id)
                .then((fresh) => {
                  setQueuePatient((current) =>
                    current?.id === fresh.id ? fresh : current,
                  )
                })
                .catch(() => {
                  // Keep the search result patient if refresh fails.
                })
            }}
          />
        </div>
      </div>
      <RegisterPatientDrawer
        open={isRegisterOpen}
        onClose={() => setIsRegisterOpen(false)}
        onRegister={(payload) => {
          registerMutation.mutate(payload)
        }}
        isSubmitting={registerMutation.isPending}
      />
      <AddToQueueModal
        open={queuePatient !== null}
        patient={queuePatient}
        initialVitals={addToQueueInitialVitals}
        onClose={() => setQueuePatient(null)}
        onConfirm={(payload) => {
          addToQueueMutation.mutate(payload)
        }}
        isSubmitting={addToQueueMutation.isPending}
      />
      <PatientHistoryDrawer
        open={historyPatient !== null}
        patient={historyPatient}
        onClose={() => {
          setHistoryPatient(null)
        }}
        canEditClinicalFactors={canEditClinicalFactors}
        isSavingClinicalFactors={updateClinicalFactorsMutation.isPending}
        onSaveClinicalFactors={(input) => {
          if (!historyPatient) {
            return
          }
          updateClinicalFactorsMutation.mutate({
            patientId: historyPatient.id,
            allergies: input.allergies,
            chronicConditions: input.chronicConditions,
          })
        }}
      />
      <EditVitalsModal
        open={vitalsEntry !== null}
        entry={vitalsEntry}
        isSubmitting={vitalsMutation.isPending}
        onClose={() => setVitalsEntry(null)}
        onSave={(vitals) => {
          if (!vitalsEntry) {
            return
          }
          vitalsMutation.mutate({
            queueEntryId: vitalsEntry.id,
            tokenNumber: vitalsEntry.tokenNumber,
            vitals,
          })
        }}
      />
    </div>
  )
}

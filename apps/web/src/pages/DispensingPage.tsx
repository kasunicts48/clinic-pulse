import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import {
  IntegratedBillModal,
  type IntegratedBillSubmitPayload,
} from '../components/billing/IntegratedBillModal'
import {
  DispensingPanel,
  type SubstituteRequest,
} from '../components/dispensing/DispensingPanel'
import { useNetworkStatus } from '../hooks/useNetworkStatus'
import { getActiveTenantId } from '../services/authService'
import {
  completeDispensing,
  createBill,
  getClinicProfile,
  listInventory,
  listReadyForDispensing,
  listSubstitutionLogs,
  substituteDispenseItem,
  type CompleteDispensingResult,
} from '../services/clinicService'
import { mutateOrEnqueue } from '../services/offlineSyncService'
import type { UserRole } from '../types/clinic'
import { isOfflineCashOrCard } from '../types/offlineSync'
import { paymentStatusLabel } from '../utils/displayLabels'
import { formatLkr } from '../utils/inventoryStock'
import { notifyStatus as setStatus } from '../utils/notify'
import { toUserFacingMessage } from '../utils/userFacingError'

type DispenseActor = Extract<UserRole, 'CLINIC_DOCTOR' | 'CLINIC_ASSISTANT'>

export interface DispensingPageProps {
  preferredQueueEntryId?: string | null
}

export function DispensingPage({
  preferredQueueEntryId = null,
}: DispensingPageProps) {
  const queryClient = useQueryClient()
  const TENANT_ID = getActiveTenantId()
  const { isOnline } = useNetworkStatus()
  const [actorRole, setActorRole] = useState<DispenseActor>('CLINIC_ASSISTANT')
  const [selectedQueueEntryId, setSelectedQueueEntryId] = useState<string | null>(
    preferredQueueEntryId,
  )
  const [billContext, setBillContext] = useState<CompleteDispensingResult | null>(
    null,
  )
  const [savedBillId, setSavedBillId] = useState<string | null>(null)

  useEffect(() => {
    if (preferredQueueEntryId) {
      setSelectedQueueEntryId(preferredQueueEntryId)
    }
  }, [preferredQueueEntryId])

  const clinicQuery = useQuery({
    queryKey: ['clinic', TENANT_ID],
    queryFn: () => getClinicProfile(TENANT_ID),
  })

  const jobsQuery = useQuery({
    queryKey: ['dispensing', TENANT_ID],
    queryFn: () => listReadyForDispensing(TENANT_ID),
  })

  useEffect(() => {
    if (!preferredQueueEntryId || jobsQuery.isLoading) {
      return
    }
    const jobs = jobsQuery.data ?? []
    const match = jobs.find(
      (job) => job.queueEntry.id === preferredQueueEntryId,
    )
    if (!match) {
      setStatus(
        'That patient is not ready for dispensing yet. Finalize consultation first.',
        'error',
      )
    }
  }, [preferredQueueEntryId, jobsQuery.data, jobsQuery.isLoading])

  const inventoryQuery = useQuery({
    queryKey: ['inventory', TENANT_ID],
    queryFn: () => listInventory(TENANT_ID),
  })

  const logsQuery = useQuery({
    queryKey: ['substitution-logs', TENANT_ID],
    queryFn: () => listSubstitutionLogs(TENANT_ID),
  })

  const invalidateAll = () => {
    // Fire-and-forget so bill/dispense success UI is not blocked on refetch.
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: ['dispensing', TENANT_ID] }),
      queryClient.invalidateQueries({ queryKey: ['inventory', TENANT_ID] }),
      queryClient.invalidateQueries({ queryKey: ['substitution-logs', TENANT_ID] }),
      queryClient.invalidateQueries({ queryKey: ['queue', TENANT_ID] }),
      queryClient.invalidateQueries({ queryKey: ['bills', TENANT_ID] }),
    ])
  }

  const substituteMutation = useMutation({
    mutationFn: (request: SubstituteRequest) =>
      substituteDispenseItem(TENANT_ID, {
        ...request,
        substitutedByRole: actorRole,
      }),
    onSuccess: (result) => {
      invalidateAll()
      setStatus(
        `Dispensing change recorded: ${result.log.originalMedicine} → ${result.log.substitutedMedicine}`,
        'success',
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't record the dispensing change."),
        'error',
      )
    },
  })

  const completeMutation = useMutation({
    mutationFn: (consultationId: string) =>
      completeDispensing(TENANT_ID, consultationId),
    onSuccess: (result) => {
      invalidateAll()
      const summary = result.deductions
        .map((row) => `${row.medicineName} −${row.looseQuantity}`)
        .join('; ')
      setStatus(
        `Dispensing completed for ${result.queueEntry.tokenNumber}. Stock deducted: ${summary || 'none'}. Open bill to collect payment.`,
        'success',
      )
      setSavedBillId(null)
      setBillContext(result)
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't complete dispensing."),
        'error',
      )
    },
  })

  const billMutation = useMutation({
    mutationFn: (payload: IntegratedBillSubmitPayload) => {
      if (!isOnline && !isOfflineCashOrCard(payload.paymentMode)) {
        throw new Error(
          'Bank transfer and LankaQR billing require a connection.',
        )
      }
      const input = {
        consultationId: payload.consultationId,
        patientId: payload.patientId,
        consultationFee: payload.consultationFee,
        procedureCharges: payload.procedureCharges,
        medicineSubtotal: payload.medicineSubtotal,
        paymentStatus: payload.paymentStatus,
        paymentMode: payload.paymentMode,
        paidAmount: payload.paidAmount,
      }
      if (!isOfflineCashOrCard(payload.paymentMode)) {
        return createBill(TENANT_ID, input).then((data) => ({
          outcome: 'synced' as const,
          data,
        }))
      }
      return mutateOrEnqueue({
        tenantId: TENANT_ID,
        payload: {
          opType: 'finalizeDispenseAndBill',
          input: {
            ...input,
            paymentMode: payload.paymentMode,
          },
        },
        execute: () => createBill(TENANT_ID, input),
      })
    },
    onSuccess: (result) => {
      invalidateAll()
      if (result.outcome === 'queued') {
        setSavedBillId(null)
        setBillContext(null)
        setStatus(
          'Bill saved offline',
          'success',
          'Cash/Card bill will sync when you are back online. Stock will deduct on sync.',
        )
        return
      }
      const bill = result.data
      setSavedBillId(null)
      setBillContext(null)
      setStatus(
        `Bill ${bill.id} saved — total ${formatLkr(bill.totalAmount)}, paid ${formatLkr(bill.paidAmount)} (${paymentStatusLabel(bill.paymentStatus)}).`,
        'success',
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't save the bill."),
        'error',
      )
    },
  })

  return (
    <div className="cp-page">
      <div className="cp-card cp-card-pad flex flex-wrap items-center justify-end gap-2">
        <div
          className="inline-flex rounded-xl border border-border bg-surface-muted/60 p-0.5"
          role="group"
          aria-label="Dispensing actor role"
        >
          <button
            type="button"
            onClick={() => setActorRole('CLINIC_ASSISTANT')}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-sm font-semibold transition duration-200 active:scale-[0.98] ${
              actorRole === 'CLINIC_ASSISTANT'
                ? 'bg-amber-600 text-white'
                : 'text-muted hover:bg-surface hover:text-ink'
            }`}
          >
            Assistant
          </button>
          <button
            type="button"
            onClick={() => setActorRole('CLINIC_DOCTOR')}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-sm font-semibold transition duration-200 active:scale-[0.98] ${
              actorRole === 'CLINIC_DOCTOR'
                ? 'bg-accent text-white dark:text-slate-950'
                : 'text-muted hover:bg-surface hover:text-ink'
            }`}
          >
            Doctor
          </button>
        </div>
      </div>

      <DispensingPanel
        jobs={jobsQuery.data ?? []}
        inventory={inventoryQuery.data ?? []}
        substitutionLogs={logsQuery.data ?? []}
        actorRole={actorRole}
        preferredQueueEntryId={selectedQueueEntryId}
        isLoading={jobsQuery.isLoading}
        isBusy={substituteMutation.isPending || completeMutation.isPending}
        onSubstitute={(request) => substituteMutation.mutate(request)}
        onCompleteDispensing={(consultationId) =>
          completeMutation.mutate(consultationId)
        }
        onSelectQueueEntry={setSelectedQueueEntryId}
      />

      {clinicQuery.data && billContext ? (
        <IntegratedBillModal
          open={billContext !== null}
          clinic={clinicQuery.data}
          patient={billContext.queueEntry.patient}
          consultation={billContext.consultation}
          inventory={inventoryQuery.data ?? []}
          savedBillId={savedBillId}
          isSubmitting={billMutation.isPending}
          isOffline={!isOnline}
          onClose={() => {
            setBillContext(null)
            setSavedBillId(null)
          }}
          onSubmit={(payload) => {
            billMutation.mutate(payload)
          }}
        />
      ) : null}
    </div>
  )
}

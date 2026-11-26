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
import { StatusBanner, type StatusTone } from '../components/ui/StatusBanner'
import type { UserRole } from '../types/clinic'
import { paymentStatusLabel } from '../utils/displayLabels'
import { formatLkr } from '../utils/inventoryStock'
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
  const [actorRole, setActorRole] = useState<DispenseActor>('CLINIC_ASSISTANT')
  const [statusMessage, setStatusMessage] = useState(
    'Dispense in-house items, record substitutions, then bill to deduct stock.',
  )
  const [statusTone, setStatusTone] = useState<StatusTone>('neutral')
  const [selectedQueueEntryId, setSelectedQueueEntryId] = useState<string | null>(
    preferredQueueEntryId,
  )

  const setStatus = (message: string, tone: StatusTone = 'neutral') => {
    setStatusMessage(message)
    setStatusTone(tone)
    if (tone === 'error') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }
  const [billContext, setBillContext] = useState<CompleteDispensingResult | null>(
    null,
  )
  const [savedBillId, setSavedBillId] = useState<string | null>(null)
  const [billError, setBillError] = useState<string | null>(null)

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

  const invalidateAll = async () => {
    await Promise.all([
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
    onSuccess: async (result) => {
      await invalidateAll()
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
    onSuccess: async (result) => {
      await invalidateAll()
      const summary = result.deductions
        .map((row) => `${row.medicineName} −${row.looseQuantity}`)
        .join('; ')
      setStatus(
        `Dispensing completed for ${result.queueEntry.tokenNumber}. Stock deducted: ${summary || 'none'}. Open bill to collect payment.`,
        'success',
      )
      setSavedBillId(null)
      setBillError(null)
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
    mutationFn: (payload: IntegratedBillSubmitPayload) =>
      createBill(TENANT_ID, {
        consultationId: payload.consultationId,
        patientId: payload.patientId,
        consultationFee: payload.consultationFee,
        procedureCharges: payload.procedureCharges,
        medicineSubtotal: payload.medicineSubtotal,
        paymentStatus: payload.paymentStatus,
        paymentMode: payload.paymentMode,
        paidAmount: payload.paidAmount,
      }),
    onSuccess: async (bill) => {
      await invalidateAll()
      setSavedBillId(bill.id)
      setBillError(null)
      setStatus(
        `Bill ${bill.id} saved — total ${formatLkr(bill.totalAmount)}, paid ${formatLkr(bill.paidAmount)} (${paymentStatusLabel(bill.paymentStatus)}).`,
        'success',
      )
    },
    onError: (error: unknown) => {
      const message = toUserFacingMessage(error, "Couldn't save the bill.")
      setBillError(message)
      setStatus(message, 'error')
    },
  })

  return (
    <div className="cp-page">
      <StatusBanner message={statusMessage} tone={statusTone} />

      <div className="cp-card flex flex-wrap items-center justify-end gap-2 p-3">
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
          errorMessage={billError}
          onClose={() => {
            setBillContext(null)
            setSavedBillId(null)
            setBillError(null)
          }}
          onSubmit={(payload) => {
            setBillError(null)
            billMutation.mutate(payload)
          }}
        />
      ) : null}
    </div>
  )
}

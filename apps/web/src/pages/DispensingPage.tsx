import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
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
import type { UserRole } from '../types/clinic'
import { formatLkr } from '../utils/inventoryStock'


type DispenseActor = Extract<UserRole, 'CLINIC_DOCTOR' | 'CLINIC_ASSISTANT'>

export function DispensingPage() {
  const queryClient = useQueryClient()
  const TENANT_ID = getActiveTenantId()
  const [actorRole, setActorRole] = useState<DispenseActor>('CLINIC_ASSISTANT')
  const [statusMessage, setStatusMessage] = useState(
    'Dispense IN_HOUSE items, record substitutions, then bill to deduct stock atomically.',
  )
  const [billContext, setBillContext] = useState<CompleteDispensingResult | null>(
    null,
  )
  const [savedBillId, setSavedBillId] = useState<string | null>(null)

  const clinicQuery = useQuery({
    queryKey: ['clinic', TENANT_ID],
    queryFn: () => getClinicProfile(TENANT_ID),
  })

  const jobsQuery = useQuery({
    queryKey: ['dispensing', TENANT_ID],
    queryFn: () => listReadyForDispensing(TENANT_ID),
  })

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
      setStatusMessage(
        `Substitution recorded: ${result.log.originalMedicine} → ${result.log.substitutedMedicine}`,
      )
    },
    onError: (error: unknown) => {
      setStatusMessage(
        error instanceof Error ? error.message : 'Substitution failed',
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
      setStatusMessage(
        `Dispensing completed for ${result.queueEntry.tokenNumber}. Stock deducted: ${summary || 'none'}. Open bill to collect payment.`,
      )
      setSavedBillId(null)
      setBillContext(result)
    },
    onError: (error: unknown) => {
      setStatusMessage(
        error instanceof Error ? error.message : 'Failed to complete dispensing',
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
      setStatusMessage(
        `Bill ${bill.id} saved — total ${formatLkr(bill.totalAmount)}, paid ${formatLkr(bill.paidAmount)} (${bill.paymentStatus}).`,
      )
    },
    onError: (error: unknown) => {
      setStatusMessage(
        error instanceof Error ? error.message : 'Failed to save bill',
      )
    },
  })

  return (
    <div className="cp-page">
      <div className="cp-card flex flex-wrap items-center justify-end gap-3 p-3">
        <div
          className="inline-flex rounded-lg border border-border-strong bg-surface p-0.5"
          role="group"
          aria-label="Dispensing actor role"
        >
          <button
            type="button"
            onClick={() => setActorRole('CLINIC_ASSISTANT')}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              actorRole === 'CLINIC_ASSISTANT'
                ? 'bg-amber-600 text-white'
                : 'text-muted'
            }`}
          >
            Assistant
          </button>
          <button
            type="button"
            onClick={() => setActorRole('CLINIC_DOCTOR')}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              actorRole === 'CLINIC_DOCTOR'
                ? 'bg-accent text-white dark:text-gray-950'
                : 'text-muted'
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
        isLoading={jobsQuery.isLoading}
        isBusy={substituteMutation.isPending || completeMutation.isPending}
        onSubstitute={(request) => substituteMutation.mutate(request)}
        onCompleteDispensing={(consultationId) =>
          completeMutation.mutate(consultationId)
        }
      />
      <p className="text-sm text-muted" role="status">
        {statusMessage}
      </p>

      {clinicQuery.data && billContext ? (
        <IntegratedBillModal
          open={billContext !== null}
          clinic={clinicQuery.data}
          patient={billContext.queueEntry.patient}
          consultation={billContext.consultation}
          inventory={inventoryQuery.data ?? []}
          savedBillId={savedBillId}
          isSubmitting={billMutation.isPending}
          onClose={() => {
            setBillContext(null)
            setSavedBillId(null)
          }}
          onSubmit={(payload) => billMutation.mutate(payload)}
        />
      ) : null}
    </div>
  )
}

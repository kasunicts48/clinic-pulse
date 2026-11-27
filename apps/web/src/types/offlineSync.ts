import type { PaymentMode, QueueStatus, Vitals } from './clinic'
import type { PrescriptionTemplate } from './clinic'
import type {
  AddToQueueInput,
  CreateBillInput,
  FinalizeDispenseSubstitutionInput,
  RegisterPatientInput,
  SaveConsultationInput,
  UpdatePatientInput,
} from './clinicApi'

export const OFFLINE_OUTBOX_DB_NAME = 'clinicpulse-outbox'
export const OFFLINE_OUTBOX_DB_VERSION = 1
export const OFFLINE_OUTBOX_STORE = 'outbox'
export const OUTBOX_SCHEMA_VERSION = 1 as const

export type OfflineOpType =
  | 'registerPatient'
  | 'updatePatient'
  | 'addToQueue'
  | 'updateQueueVitals'
  | 'updateQueueStatus'
  | 'createPrescriptionTemplate'
  | 'updatePrescriptionTemplate'
  | 'deletePrescriptionTemplate'
  | 'finalizeConsultation'
  | 'finalizeDispenseAndBill'

export type OutboxItemStatus = 'pending' | 'syncing' | 'failed'

export type OfflineQueueStatusAllowed = Extract<
  QueueStatus,
  'WAITING' | 'IN_CONSULTATION' | 'CANCELLED'
>

export type OfflinePaymentModeAllowed = Extract<PaymentMode, 'CASH' | 'CARD'>

export type RegisterPatientPayload = {
  opType: 'registerPatient'
  input: RegisterPatientInput
}

export type UpdatePatientPayload = {
  opType: 'updatePatient'
  patientId: string
  input: UpdatePatientInput
}

export type AddToQueuePayload = {
  opType: 'addToQueue'
  input: AddToQueueInput
  /** Client-only placeholder until sync assigns a real queue entry. */
  localTempId: string
}

export type UpdateQueueVitalsPayload = {
  opType: 'updateQueueVitals'
  queueEntryId: string
  vitals: Vitals
}

export type UpdateQueueStatusPayload = {
  opType: 'updateQueueStatus'
  queueEntryId: string
  status: OfflineQueueStatusAllowed
}

export type CreatePrescriptionTemplatePayload = {
  opType: 'createPrescriptionTemplate'
  input: Omit<PrescriptionTemplate, 'id' | 'tenant_id'>
}

export type UpdatePrescriptionTemplatePayload = {
  opType: 'updatePrescriptionTemplate'
  templateId: string
  input: Partial<Omit<PrescriptionTemplate, 'id' | 'tenant_id'>>
}

export type DeletePrescriptionTemplatePayload = {
  opType: 'deletePrescriptionTemplate'
  templateId: string
  templateName?: string
}

export type FinalizeConsultationPayload = {
  opType: 'finalizeConsultation'
  input: SaveConsultationInput
}

export type FinalizeDispenseAndBillPayload = {
  opType: 'finalizeDispenseAndBill'
  input: CreateBillInput & { paymentMode: OfflinePaymentModeAllowed }
  substitutions?: FinalizeDispenseSubstitutionInput[]
}

export type OfflineOpPayload =
  | RegisterPatientPayload
  | UpdatePatientPayload
  | AddToQueuePayload
  | UpdateQueueVitalsPayload
  | UpdateQueueStatusPayload
  | CreatePrescriptionTemplatePayload
  | UpdatePrescriptionTemplatePayload
  | DeletePrescriptionTemplatePayload
  | FinalizeConsultationPayload
  | FinalizeDispenseAndBillPayload

export type OutboxItem = {
  id: string
  schemaVersion: typeof OUTBOX_SCHEMA_VERSION
  tenantId: string
  opType: OfflineOpType
  payload: OfflineOpPayload
  createdAt: string
  attempts: number
  lastError?: string
  status: OutboxItemStatus
  label: string
}

export type ConnectionSyncState =
  | 'online'
  | 'offline'
  | 'syncing'
  | 'attention'

export type MutateOrEnqueueResult<T> =
  | { outcome: 'synced'; data: T }
  | { outcome: 'queued'; itemId: string }

export const OFFLINE_CASH_CARD_MODES: readonly OfflinePaymentModeAllowed[] = [
  'CASH',
  'CARD',
]

export function isOfflineCashOrCard(
  mode: PaymentMode,
): mode is OfflinePaymentModeAllowed {
  return mode === 'CASH' || mode === 'CARD'
}

export function isOfflineQueueStatusAllowed(
  status: QueueStatus,
): status is OfflineQueueStatusAllowed {
  return (
    status === 'WAITING' ||
    status === 'IN_CONSULTATION' ||
    status === 'CANCELLED'
  )
}

export function isLikelyLocalTempId(id: string): boolean {
  return id.startsWith('local_') || id.startsWith('pending_')
}

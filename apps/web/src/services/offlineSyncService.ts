import type {
  MutateOrEnqueueResult,
  OfflineOpPayload,
  OfflineOpType,
  OutboxItem,
} from '../types/offlineSync'
import {
  isLikelyLocalTempId,
  isOfflineCashOrCard,
  isOfflineQueueStatusAllowed,
  OUTBOX_SCHEMA_VERSION,
} from '../types/offlineSync'
import { isNetworkError, toUserFacingMessage } from '../utils/userFacingError'
import {
  addToQueue,
  ApiError,
  createBill,
  createPrescriptionTemplate,
  deletePrescriptionTemplate,
  registerPatient,
  saveConsultation,
  updatePatient,
  updatePrescriptionTemplate,
  updateQueueStatus,
  updateQueueVitals,
} from './apiClinicService'
import {
  deleteOutboxItem,
  listOutboxItems,
  listPendingOrFailed,
  putOutboxItem,
  updateOutboxItemStatus,
} from './offlineOutboxStore'

export const OUTBOX_CHANGED_EVENT = 'clinicpulse:outbox-changed'

export type OutboxChangedDetail = {
  tenantId: string
}

let replayInFlight: Promise<ReplaySummary> | null = null

export type ReplaySummary = {
  processed: number
  succeeded: number
  failed: number
  stoppedReason?: 'unauthorized' | 'network' | 'hard_failure' | 'empty'
}

function emitOutboxChanged(tenantId: string): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<OutboxChangedDetail>(OUTBOX_CHANGED_EVENT, {
      detail: { tenantId },
    }),
  )
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `outbox_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

export function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

export function isEnqueueableNetworkFailure(error: unknown): boolean {
  if (error instanceof ApiError && error.status === 0) return true
  if (isNetworkError(error)) return true
  if (error instanceof ApiError && error.status === 401) return false
  return false
}

function opLabel(payload: OfflineOpPayload): string {
  switch (payload.opType) {
    case 'registerPatient':
      return `Register patient (${payload.input.fullName})`
    case 'updatePatient':
      return 'Update patient'
    case 'addToQueue':
      return 'Add to queue'
    case 'updateQueueVitals':
      return 'Update vitals'
    case 'updateQueueStatus':
      return `Queue status → ${payload.status}`
    case 'createPrescriptionTemplate':
      return `Create template (${payload.input.name})`
    case 'updatePrescriptionTemplate':
      return 'Update template'
    case 'deletePrescriptionTemplate':
      return payload.templateName
        ? `Delete template (${payload.templateName})`
        : 'Delete template'
    case 'finalizeConsultation':
      return 'Finalize consultation'
    case 'finalizeDispenseAndBill':
      return `Bill (${payload.input.paymentMode})`
    default:
      return 'Queued action'
  }
}

function assertEnqueueablePayload(payload: OfflineOpPayload): void {
  switch (payload.opType) {
    case 'updateQueueStatus':
      if (!isOfflineQueueStatusAllowed(payload.status)) {
        throw new Error(
          'This queue status change requires a connection and cannot be saved offline.',
        )
      }
      if (isLikelyLocalTempId(payload.queueEntryId)) {
        throw new Error('Sync the queue entry first, then update its status.')
      }
      break
    case 'updateQueueVitals':
      if (isLikelyLocalTempId(payload.queueEntryId)) {
        throw new Error('Sync the queue entry first, then update vitals.')
      }
      break
    case 'updatePatient':
      if (isLikelyLocalTempId(payload.patientId)) {
        throw new Error('Sync the patient first, then update their profile.')
      }
      break
    case 'addToQueue':
      if (isLikelyLocalTempId(payload.input.patientId)) {
        throw new Error('Sync the patient first, then add them to the queue.')
      }
      break
    case 'finalizeConsultation':
      if (
        isLikelyLocalTempId(payload.input.queueEntryId) ||
        isLikelyLocalTempId(payload.input.patientId)
      ) {
        throw new Error('Sync the queue entry first, then finalize.')
      }
      break
    case 'finalizeDispenseAndBill':
      if (!isOfflineCashOrCard(payload.input.paymentMode)) {
        throw new Error(
          'Bank transfer and LankaQR billing require a connection.',
        )
      }
      if (isLikelyLocalTempId(payload.input.consultationId)) {
        throw new Error('Sync the consultation first, then save the bill.')
      }
      break
    case 'updatePrescriptionTemplate':
    case 'deletePrescriptionTemplate':
      if (isLikelyLocalTempId(
        payload.opType === 'updatePrescriptionTemplate'
          ? payload.templateId
          : payload.templateId,
      )) {
        throw new Error('Sync the template first, then change it.')
      }
      break
    default:
      break
  }
}

export async function enqueueOutboxItem(
  tenantId: string,
  payload: OfflineOpPayload,
): Promise<OutboxItem> {
  assertEnqueueablePayload(payload)
  const item: OutboxItem = {
    id: newId(),
    schemaVersion: OUTBOX_SCHEMA_VERSION,
    tenantId,
    opType: payload.opType,
    payload,
    createdAt: new Date().toISOString(),
    attempts: 0,
    status: 'pending',
    label: opLabel(payload),
  }
  await putOutboxItem(item)
  emitOutboxChanged(tenantId)
  return item
}

export async function getOutboxSnapshot(tenantId: string): Promise<{
  items: OutboxItem[]
  pendingCount: number
  failedCount: number
}> {
  const items = await listOutboxItems(tenantId)
  return {
    items,
    pendingCount: items.filter((i) => i.status === 'pending' || i.status === 'syncing')
      .length,
    failedCount: items.filter((i) => i.status === 'failed').length,
  }
}

async function executeOp(tenantId: string, item: OutboxItem): Promise<void> {
  const payload = item.payload
  switch (payload.opType) {
    case 'registerPatient':
      await registerPatient(tenantId, payload.input)
      return
    case 'updatePatient':
      await updatePatient(tenantId, payload.patientId, payload.input)
      return
    case 'addToQueue':
      await addToQueue(tenantId, payload.input)
      return
    case 'updateQueueVitals':
      await updateQueueVitals(tenantId, payload.queueEntryId, payload.vitals)
      return
    case 'updateQueueStatus':
      await updateQueueStatus(tenantId, payload.queueEntryId, payload.status)
      return
    case 'createPrescriptionTemplate':
      await createPrescriptionTemplate(tenantId, payload.input)
      return
    case 'updatePrescriptionTemplate':
      await updatePrescriptionTemplate(
        tenantId,
        payload.templateId,
        payload.input,
      )
      return
    case 'deletePrescriptionTemplate':
      await deletePrescriptionTemplate(tenantId, payload.templateId)
      return
    case 'finalizeConsultation': {
      try {
        await updateQueueStatus(
          tenantId,
          payload.input.queueEntryId,
          'IN_CONSULTATION',
        )
      } catch (error) {
        // Already moved toward dispensing / completed — still try save.
        const message = toUserFacingMessage(error, '')
        const recoverable =
          /ready for dispensing|already|finalized|completed/i.test(message) ||
          (error instanceof ApiError &&
            (error.status === 400 || error.status === 409))
        if (!recoverable) throw error
      }
      await saveConsultation(tenantId, payload.input)
      return
    }
    case 'finalizeDispenseAndBill': {
      await createBill(tenantId, {
        ...payload.input,
        substitutions: payload.substitutions,
      })
      return
    }
    default: {
      const _exhaustive: never = payload
      void _exhaustive
      throw new Error(`Unsupported offline op`)
    }
  }
}

function isAlreadyBilledError(error: unknown): boolean {
  const message = toUserFacingMessage(error, '')
  return /already been dispensed|already.*bill/i.test(message)
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401
}

export async function replayOutbox(tenantId: string): Promise<ReplaySummary> {
  if (replayInFlight) return replayInFlight

  replayInFlight = (async (): Promise<ReplaySummary> => {
    if (isBrowserOffline()) {
      return {
        processed: 0,
        succeeded: 0,
        failed: 0,
        stoppedReason: 'network',
      }
    }

    const items = await listPendingOrFailed(tenantId)
    if (items.length === 0) {
      return {
        processed: 0,
        succeeded: 0,
        failed: 0,
        stoppedReason: 'empty',
      }
    }

    let processed = 0
    let succeeded = 0
    let failed = 0

    for (const item of items) {
      processed += 1
      await updateOutboxItemStatus(item.id, {
        status: 'syncing',
        attempts: item.attempts + 1,
        lastError: null,
      })
      emitOutboxChanged(tenantId)

      try {
        await executeOp(tenantId, item)
        await deleteOutboxItem(item.id)
        succeeded += 1
        emitOutboxChanged(tenantId)
      } catch (error) {
        if (isUnauthorized(error)) {
          await updateOutboxItemStatus(item.id, {
            status: 'pending',
            lastError: 'Sign in again — queued items were kept locally.',
          })
          emitOutboxChanged(tenantId)
          return {
            processed,
            succeeded,
            failed,
            stoppedReason: 'unauthorized',
          }
        }

        if (isEnqueueableNetworkFailure(error) || isBrowserOffline()) {
          await updateOutboxItemStatus(item.id, {
            status: 'pending',
            lastError: toUserFacingMessage(
              error,
              "Can't reach the server. Will retry when online.",
            ),
          })
          emitOutboxChanged(tenantId)
          return {
            processed,
            succeeded,
            failed,
            stoppedReason: 'network',
          }
        }

        if (
          item.opType === 'finalizeDispenseAndBill' &&
          isAlreadyBilledError(error)
        ) {
          await deleteOutboxItem(item.id)
          succeeded += 1
          emitOutboxChanged(tenantId)
          continue
        }

        failed += 1
        await updateOutboxItemStatus(item.id, {
          status: 'failed',
          lastError: toUserFacingMessage(
            error,
            'This queued action needs attention.',
          ),
        })
        emitOutboxChanged(tenantId)
        return {
          processed,
          succeeded,
          failed,
          stoppedReason: 'hard_failure',
        }
      }
    }

    return { processed, succeeded, failed }
  })()

  try {
    return await replayInFlight
  } finally {
    replayInFlight = null
  }
}

export async function retryFailedItem(
  tenantId: string,
  itemId: string,
): Promise<void> {
  await updateOutboxItemStatus(itemId, {
    status: 'pending',
    lastError: null,
  })
  emitOutboxChanged(tenantId)
  await replayOutbox(tenantId)
}

/**
 * Run a live mutation, or enqueue when offline / network-down.
 * Does not enqueue on auth failures or domain validation errors.
 */
export async function mutateOrEnqueue<T>(options: {
  tenantId: string
  payload: OfflineOpPayload
  execute: () => Promise<T>
}): Promise<MutateOrEnqueueResult<T>> {
  const { tenantId, payload, execute } = options

  if (isBrowserOffline()) {
    const item = await enqueueOutboxItem(tenantId, payload)
    return { outcome: 'queued', itemId: item.id }
  }

  try {
    const data = await execute()
    return { outcome: 'synced', data }
  } catch (error) {
    if (isUnauthorized(error)) {
      throw error
    }
    if (isEnqueueableNetworkFailure(error)) {
      try {
        const item = await enqueueOutboxItem(tenantId, payload)
        return { outcome: 'queued', itemId: item.id }
      } catch (enqueueError) {
        throw enqueueError
      }
    }
    throw error
  }
}

export function offlineOpTypeList(): OfflineOpType[] {
  return [
    'registerPatient',
    'updatePatient',
    'addToQueue',
    'updateQueueVitals',
    'updateQueueStatus',
    'createPrescriptionTemplate',
    'updatePrescriptionTemplate',
    'deletePrescriptionTemplate',
    'finalizeConsultation',
    'finalizeDispenseAndBill',
  ]
}

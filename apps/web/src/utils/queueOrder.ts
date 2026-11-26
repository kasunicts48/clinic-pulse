import type { QueueEntry, QueueStatus } from '../types/clinic'

/** Operational priority for today's live queue (lower = higher priority). */
export const QUEUE_STATUS_PRIORITY: Record<QueueStatus, number> = {
  IN_CONSULTATION: 0,
  WAITING: 1,
  READY_FOR_DISPENSING: 2,
  COMPLETED: 3,
  CANCELLED: 4,
}

function tokenSortKey(tokenNumber: string): number {
  const match = tokenNumber.match(/(\d+)\s*$/)
  if (!match) {
    return Number.MAX_SAFE_INTEGER
  }
  return Number.parseInt(match[1], 10)
}

export function compareQueueEntries(a: QueueEntry, b: QueueEntry): number {
  const byStatus =
    QUEUE_STATUS_PRIORITY[a.status] - QUEUE_STATUS_PRIORITY[b.status]
  if (byStatus !== 0) {
    return byStatus
  }

  const byToken = tokenSortKey(a.tokenNumber) - tokenSortKey(b.tokenNumber)
  if (byToken !== 0) {
    return byToken
  }

  return Date.parse(a.createdAt) - Date.parse(b.createdAt)
}

export function sortQueueEntriesByPriority(
  entries: QueueEntry[],
): QueueEntry[] {
  return [...entries].sort(compareQueueEntries)
}

export function isSettledQueueStatus(status: QueueStatus): boolean {
  return status === 'COMPLETED' || status === 'CANCELLED'
}

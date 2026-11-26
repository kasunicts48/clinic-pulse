import { QueueStatus } from '@prisma/client';

/** Operational priority for today's live queue (lower = higher priority). */
export const QUEUE_STATUS_PRIORITY: Record<QueueStatus, number> = {
  IN_CONSULTATION: 0,
  WAITING: 1,
  READY_FOR_DISPENSING: 2,
  COMPLETED: 3,
  CANCELLED: 4,
};

function tokenSortKey(tokenNumber: string): number {
  const match = tokenNumber.match(/(\d+)\s*$/);
  if (!match) {
    return Number.MAX_SAFE_INTEGER;
  }
  return Number.parseInt(match[1], 10);
}

export type QueueOrderable = {
  status: QueueStatus;
  tokenNumber: string;
  createdAt: Date | string;
};

/**
 * Sort live-queue rows: status priority, then token number, then createdAt.
 * Stable for same-day boards; does not change tenant scoping.
 */
export function compareQueueEntries(
  a: QueueOrderable,
  b: QueueOrderable,
): number {
  const byStatus =
    QUEUE_STATUS_PRIORITY[a.status] - QUEUE_STATUS_PRIORITY[b.status];
  if (byStatus !== 0) {
    return byStatus;
  }

  const byToken = tokenSortKey(a.tokenNumber) - tokenSortKey(b.tokenNumber);
  if (byToken !== 0) {
    return byToken;
  }

  const aCreated =
    typeof a.createdAt === 'string'
      ? Date.parse(a.createdAt)
      : a.createdAt.getTime();
  const bCreated =
    typeof b.createdAt === 'string'
      ? Date.parse(b.createdAt)
      : b.createdAt.getTime();
  return aCreated - bCreated;
}

export function sortQueueEntriesByPriority<T extends QueueOrderable>(
  entries: T[],
): T[] {
  return [...entries].sort(compareQueueEntries);
}

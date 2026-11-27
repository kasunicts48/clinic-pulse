import {
  OFFLINE_OUTBOX_DB_NAME,
  OFFLINE_OUTBOX_DB_VERSION,
  OFFLINE_OUTBOX_STORE,
  type OutboxItem,
  type OutboxItemStatus,
} from '../types/offlineSync'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(
      OFFLINE_OUTBOX_DB_NAME,
      OFFLINE_OUTBOX_DB_VERSION,
    )
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(OFFLINE_OUTBOX_STORE)) {
        const store = db.createObjectStore(OFFLINE_OUTBOX_STORE, {
          keyPath: 'id',
        })
        store.createIndex('createdAt', 'createdAt', { unique: false })
        store.createIndex('tenantId', 'tenantId', { unique: false })
        store.createIndex('status', 'status', { unique: false })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open offline outbox DB'))
  })
}

function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

export async function putOutboxItem(item: OutboxItem): Promise<void> {
  const db = await openDb()
  try {
    const tx = db.transaction(OFFLINE_OUTBOX_STORE, 'readwrite')
    await reqToPromise(tx.objectStore(OFFLINE_OUTBOX_STORE).put(item))
  } finally {
    db.close()
  }
}

export async function getOutboxItem(id: string): Promise<OutboxItem | undefined> {
  const db = await openDb()
  try {
    const tx = db.transaction(OFFLINE_OUTBOX_STORE, 'readonly')
    const value = await reqToPromise(
      tx.objectStore(OFFLINE_OUTBOX_STORE).get(id),
    )
    return value as OutboxItem | undefined
  } finally {
    db.close()
  }
}

export async function deleteOutboxItem(id: string): Promise<void> {
  const db = await openDb()
  try {
    const tx = db.transaction(OFFLINE_OUTBOX_STORE, 'readwrite')
    await reqToPromise(tx.objectStore(OFFLINE_OUTBOX_STORE).delete(id))
  } finally {
    db.close()
  }
}

export async function listOutboxItems(
  tenantId?: string,
): Promise<OutboxItem[]> {
  const db = await openDb()
  try {
    const tx = db.transaction(OFFLINE_OUTBOX_STORE, 'readonly')
    const store = tx.objectStore(OFFLINE_OUTBOX_STORE)
    const all = (await reqToPromise(store.getAll())) as OutboxItem[]
    const filtered = tenantId
      ? all.filter((item) => item.tenantId === tenantId)
      : all
    return filtered.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  } finally {
    db.close()
  }
}

export async function listPendingOrFailed(
  tenantId: string,
): Promise<OutboxItem[]> {
  const items = await listOutboxItems(tenantId)
  return items.filter(
    (item) => item.status === 'pending' || item.status === 'failed',
  )
}

export async function updateOutboxItemStatus(
  id: string,
  patch: {
    status?: OutboxItemStatus
    attempts?: number
    lastError?: string | null
  },
): Promise<OutboxItem | undefined> {
  const existing = await getOutboxItem(id)
  if (!existing) return undefined
  const next: OutboxItem = {
    ...existing,
    status: patch.status ?? existing.status,
    attempts: patch.attempts ?? existing.attempts,
    lastError:
      patch.lastError === null
        ? undefined
        : (patch.lastError ?? existing.lastError),
  }
  await putOutboxItem(next)
  return next
}

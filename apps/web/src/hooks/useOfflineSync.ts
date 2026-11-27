import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ConnectionSyncState, OutboxItem } from '../types/offlineSync'
import { notify } from '../utils/notify'
import {
  getOutboxSnapshot,
  OUTBOX_CHANGED_EVENT,
  type OutboxChangedDetail,
  replayOutbox,
  retryFailedItem,
} from '../services/offlineSyncService'
import { useNetworkStatus } from './useNetworkStatus'

export type UseOfflineSyncResult = {
  isOnline: boolean
  isSyncing: boolean
  pendingCount: number
  failedCount: number
  items: OutboxItem[]
  failedItems: OutboxItem[]
  connectionState: ConnectionSyncState
  syncNow: () => Promise<void>
  retryItem: (itemId: string) => Promise<void>
}

export function useOfflineSync(tenantId: string | null): UseOfflineSyncResult {
  const { isOnline } = useNetworkStatus()
  const queryClient = useQueryClient()
  const [items, setItems] = useState<OutboxItem[]>([])
  const [pendingCount, setPendingCount] = useState(0)
  const [failedCount, setFailedCount] = useState(0)
  const [isSyncing, setIsSyncing] = useState(false)

  const refresh = useCallback(async () => {
    if (!tenantId) {
      setItems([])
      setPendingCount(0)
      setFailedCount(0)
      return
    }
    const snapshot = await getOutboxSnapshot(tenantId)
    setItems(snapshot.items)
    setPendingCount(snapshot.pendingCount)
    setFailedCount(snapshot.failedCount)
  }, [tenantId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    const onChanged = (event: Event) => {
      const detail = (event as CustomEvent<OutboxChangedDetail>).detail
      if (!tenantId || detail?.tenantId !== tenantId) return
      void refresh()
    }
    window.addEventListener(OUTBOX_CHANGED_EVENT, onChanged)
    return () => window.removeEventListener(OUTBOX_CHANGED_EVENT, onChanged)
  }, [tenantId, refresh])

  const runSync = useCallback(
    async (opts?: { quiet?: boolean; manual?: boolean }) => {
      if (!tenantId || isSyncing) return

      if (isBrowserOfflineGuard() || !isOnline) {
        if (opts?.manual) {
          notify.error("Can't sync while offline", {
            description:
              'Reconnect to the internet, then try Sync now again. Your queued changes are still saved on this device.',
          })
        }
        return
      }

      setIsSyncing(true)
      try {
        if (!opts?.quiet) {
          notify.info('Back online — syncing queued changes…')
        }
        const summary = await replayOutbox(tenantId)
        await refresh()
        if (summary.succeeded > 0) {
          await queryClient.invalidateQueries()
        }
        if (summary.stoppedReason === 'unauthorized') {
          notify.error('Sign in again — queued items were kept locally.')
          return
        }
        if (summary.failed > 0 || summary.stoppedReason === 'hard_failure') {
          notify.error(
            "Couldn't sync all queued changes",
            {
              description:
                'Some items need attention. Check the sync banner to retry.',
            },
          )
          return
        }
        if (summary.stoppedReason === 'network') {
          notify.error("Couldn't reach the server", {
            description:
              'Queued changes were kept locally. Check your connection and try Sync now again.',
          })
          return
        }
        if (summary.succeeded > 0 && summary.failed === 0) {
          notify.success('Queued changes synced', {
            description: `${summary.succeeded} action(s) saved to the clinic database.`,
          })
          return
        }
        if (opts?.manual && summary.stoppedReason === 'empty') {
          notify.message('Nothing to sync', {
            description: 'There are no queued changes waiting.',
          })
        }
      } finally {
        setIsSyncing(false)
        await refresh()
      }
    },
    [tenantId, isSyncing, isOnline, queryClient, refresh],
  )

  const wasOnlineRef = useRef(isOnline)
  const didMountSyncRef = useRef(false)
  useEffect(() => {
    const wasOnline = wasOnlineRef.current
    wasOnlineRef.current = isOnline
    if (!tenantId || !isOnline) return
    if (!wasOnline) {
      void runSync({ quiet: false })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reconnect sync only
  }, [isOnline, tenantId])

  useEffect(() => {
    if (!tenantId || !isOnline || didMountSyncRef.current) return
    if (pendingCount + failedCount === 0) return
    didMountSyncRef.current = true
    void runSync({ quiet: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot mount drain
  }, [tenantId, isOnline, pendingCount, failedCount])

  const syncNow = useCallback(async () => {
    await runSync({ quiet: true, manual: true })
  }, [runSync])

  const retryItem = useCallback(
    async (itemId: string) => {
      if (!tenantId) return
      if (isBrowserOfflineGuard() || !isOnline) {
        notify.error("Can't sync while offline", {
          description:
            'Reconnect to the internet, then retry. Your queued changes are still saved on this device.',
        })
        return
      }
      setIsSyncing(true)
      try {
        await retryFailedItem(tenantId, itemId)
        await queryClient.invalidateQueries()
        await refresh()
      } finally {
        setIsSyncing(false)
      }
    },
    [tenantId, isOnline, queryClient, refresh],
  )

  const failedItems = items.filter((item) => item.status === 'failed')

  let connectionState: ConnectionSyncState = 'online'
  if (!isOnline) connectionState = 'offline'
  else if (isSyncing) connectionState = 'syncing'
  else if (failedCount > 0) connectionState = 'attention'
  else if (pendingCount > 0) connectionState = 'syncing'

  return {
    isOnline,
    isSyncing,
    pendingCount,
    failedCount,
    items,
    failedItems,
    connectionState,
    syncNow,
    retryItem,
  }
}

function isBrowserOfflineGuard(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

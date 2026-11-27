import { CloudOff, RefreshCw } from 'lucide-react'
import type { OutboxItem } from '../../types/offlineSync'

export interface OfflineSyncBannerProps {
  isOnline: boolean
  isSyncing: boolean
  pendingCount: number
  failedItems: OutboxItem[]
  onSyncNow: () => void
  onRetryItem: (itemId: string) => void
}

export function OfflineSyncBanner({
  isOnline,
  isSyncing,
  pendingCount,
  failedItems,
  onSyncNow,
  onRetryItem,
}: OfflineSyncBannerProps) {
  const showOffline = !isOnline
  const showFailed = failedItems.length > 0

  if (!showOffline && !showFailed) {
    return null
  }

  return (
    <div className="cp-no-print border-b border-border">
      {showOffline ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-xs text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100 sm:px-6">
          <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">You are offline</p>
            <p className="text-[11px] opacity-90 sm:text-xs">
              Supported clinic actions are saved on this device
              {pendingCount > 0
                ? ` (${pendingCount} waiting to sync)`
                : ''}
              . Bank transfer, LankaQR, stock edits, and staff changes still need
              a connection.
            </p>
          </div>
          {pendingCount > 0 || failedItems.length > 0 ? (
            <button
              type="button"
              className="cp-btn inline-flex items-center gap-1.5"
              onClick={onSyncNow}
              disabled={isSyncing}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Sync now
            </button>
          ) : null}
        </div>
      ) : null}

      {showFailed ? (
        <div className="space-y-2 bg-red-50 px-5 py-2.5 text-xs text-red-950 dark:bg-red-950/40 dark:text-red-100 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">
              {failedItems.length} queued change
              {failedItems.length === 1 ? '' : 's'} need attention
            </p>
            <button
              type="button"
              className="cp-btn inline-flex items-center gap-1.5"
              onClick={onSyncNow}
              disabled={isSyncing || !isOnline}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Sync now
            </button>
          </div>
          <ul className="space-y-1.5">
            {failedItems.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-red-200/80 bg-white/60 px-2.5 py-1.5 dark:border-red-900 dark:bg-black/20"
              >
                <div className="min-w-0">
                  <p className="font-medium">{item.label}</p>
                  {item.lastError ? (
                    <p className="text-[11px] opacity-90">{item.lastError}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="cp-btn shrink-0"
                  disabled={isSyncing || !isOnline}
                  onClick={() => onRetryItem(item.id)}
                >
                  Retry
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

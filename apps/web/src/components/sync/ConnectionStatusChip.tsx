import { CloudOff, RefreshCw, Wifi, AlertTriangle } from 'lucide-react'
import type { ConnectionSyncState } from '../../types/offlineSync'

export interface ConnectionStatusChipProps {
  connectionState: ConnectionSyncState
  pendingCount: number
  failedCount: number
  onSyncNow?: () => void
  isSyncing?: boolean
}

export function ConnectionStatusChip({
  connectionState,
  pendingCount,
  failedCount,
  onSyncNow,
  isSyncing = false,
}: ConnectionStatusChipProps) {
  const queued = pendingCount + failedCount

  if (connectionState === 'offline') {
    return (
      <button
        type="button"
        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100 sm:text-xs"
        title="You are offline. Click to try sync (requires a connection)."
        onClick={onSyncNow}
      >
        <CloudOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Offline
        {queued > 0 ? (
          <span className="tabular-nums text-amber-800/90 dark:text-amber-200/90">
            · {queued} queued
          </span>
        ) : null}
      </button>
    )
  }

  if (connectionState === 'attention' || failedCount > 0) {
    return (
      <button
        type="button"
        className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-2.5 py-1.5 text-[11px] font-medium text-red-950 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100 sm:text-xs"
        title="Some queued changes need attention"
        onClick={onSyncNow}
      >
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Needs attention
        <span className="tabular-nums">· {failedCount}</span>
      </button>
    )
  }

  if (connectionState === 'syncing' || isSyncing || pendingCount > 0) {
    return (
      <button
        type="button"
        className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-[11px] font-medium text-sky-950 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-100 sm:text-xs"
        title="Sync queued changes now"
        onClick={onSyncNow}
        disabled={isSyncing}
      >
        <RefreshCw
          className={`h-3.5 w-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        {isSyncing ? 'Syncing' : 'Pending sync'}
        {pendingCount > 0 ? (
          <span className="tabular-nums">· {pendingCount}</span>
        ) : null}
      </button>
    )
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-muted/60 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary sm:text-xs"
      title="Connected to ClinicPulse"
    >
      <Wifi className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Online
    </span>
  )
}

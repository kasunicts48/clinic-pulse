import { Building2 } from 'lucide-react'
import type { QueueStatus } from '../../types/clinic'
import { queueStatusShortLabel } from '../../utils/displayLabels'

export type QueueStatusCounts = Record<QueueStatus, number>

export interface ClinicQueueHeaderProps {
  clinicName: string
  slmcNumber: string
  tenantId: string
  queueCounts: QueueStatusCounts
}

const STATUS_ORDER: QueueStatus[] = [
  'WAITING',
  'IN_CONSULTATION',
  'READY_FOR_DISPENSING',
  'COMPLETED',
  'CANCELLED',
]

function statusBadgeClass(status: QueueStatus): string {
  switch (status) {
    case 'WAITING':
      return 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100'
    case 'IN_CONSULTATION':
      return 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-100'
    case 'READY_FOR_DISPENSING':
      return 'border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-100'
    case 'COMPLETED':
      return 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100'
    case 'CANCELLED':
      return 'border-border bg-surface-muted text-muted'
  }
}

export function ClinicQueueHeader({
  clinicName,
  slmcNumber,
  tenantId,
  queueCounts,
}: ClinicQueueHeaderProps) {
  return (
    <header className="cp-card cp-card-pad">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <Building2
              className="h-5 w-5 shrink-0 text-muted"
              aria-hidden="true"
            />
            <h1 className="truncate text-xl font-bold tracking-tight text-ink sm:text-2xl">
              {clinicName}
            </h1>
            <span className="cp-badge font-mono">{tenantId}</span>
          </div>

          <p className="text-sm text-muted">
            SLMC: <span className="font-medium text-ink">{slmcNumber}</span>
          </p>
        </div>

        <ul
          className="flex flex-wrap gap-2 sm:justify-end"
          aria-label="Queue status counts"
        >
          {STATUS_ORDER.map((status) => (
            <li
              key={status}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-medium ${statusBadgeClass(status)}`}
            >
              <span>{queueStatusShortLabel(status)}</span>
              <span className="tabular-nums font-semibold">
                {queueCounts[status]}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </header>
  )
}

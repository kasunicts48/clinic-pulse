import { Building2, ShieldAlert, Stethoscope, UserRound } from 'lucide-react'
import type { QueueStatus, UserRole } from '../../types/clinic'
import { queueStatusShortLabel } from '../../utils/displayLabels'

export type ClinicRoleOption = Extract<
  UserRole,
  'CLINIC_DOCTOR' | 'CLINIC_ASSISTANT'
>

export type QueueStatusCounts = Record<QueueStatus, number>

export interface ClinicQueueHeaderProps {
  clinicName: string
  slmcNumber: string
  tenantId: string
  role: ClinicRoleOption
  queueCounts: QueueStatusCounts
  onRoleChange: (role: ClinicRoleOption) => void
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
      return 'border-teal-200 bg-teal-50 text-teal-900 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-100'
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
  role,
  queueCounts,
  onRoleChange,
}: ClinicQueueHeaderProps) {
  const isAssistant = role === 'CLINIC_ASSISTANT'

  return (
    <header
      className={`cp-card cp-card-pad ${
        isAssistant
          ? 'border-amber-300 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/30'
          : ''
      }`}
    >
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
            <span className="cp-badge font-mono">
              {tenantId}
            </span>
          </div>

          <p className="text-sm text-muted">
            SLMC: <span className="font-medium text-ink">{slmcNumber}</span>
          </p>

          {isAssistant ? (
            <p
              className="inline-flex items-center gap-1.5 rounded border border-amber-400 bg-amber-100 px-2.5 py-1.5 text-sm font-medium text-amber-950"
              role="status"
            >
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              Assistant mode — revenue totals restricted
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 sm:items-end">
          <div
            className="inline-flex rounded-2xl border border-border bg-surface-muted/60 p-1"
            role="group"
            aria-label="Clinic role"
          >
            <button
              type="button"
              onClick={() => onRoleChange('CLINIC_DOCTOR')}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition duration-200 active:scale-[0.98] ${
                role === 'CLINIC_DOCTOR'
                  ? 'bg-accent text-white dark:text-slate-950'
                  : 'text-muted hover:bg-surface hover:text-ink'
              }`}
              aria-pressed={role === 'CLINIC_DOCTOR'}
            >
              <Stethoscope className="h-4 w-4" aria-hidden="true" />
              Doctor
            </button>
            <button
              type="button"
              onClick={() => onRoleChange('CLINIC_ASSISTANT')}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition duration-200 active:scale-[0.98] ${
                role === 'CLINIC_ASSISTANT'
                  ? 'bg-amber-600 text-white'
                  : 'text-muted hover:bg-surface hover:text-ink'
              }`}
              aria-pressed={role === 'CLINIC_ASSISTANT'}
            >
              <UserRound className="h-4 w-4" aria-hidden="true" />
              Assistant
            </button>
          </div>

          <ul className="flex flex-wrap gap-2 sm:justify-end" aria-label="Queue status counts">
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
      </div>
    </header>
  )
}

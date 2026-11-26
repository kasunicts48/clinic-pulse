import { Activity, History, Pencil } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { QueueEntry, QueueStatus, Vitals } from '../../types/clinic'
import {
  queueStatusLabel,
  queueStatusShortLabel,
  visitTypeLabel,
} from '../../utils/displayLabels'

export type QueueBoardFilter = 'ALL' | QueueStatus

export interface LiveQueueBoardProps {
  entries: QueueEntry[]
  isLoading?: boolean
  onEditVitals: (entry: QueueEntry) => void
  onStatusChange: (entry: QueueEntry, status: QueueStatus) => void
  onViewHistory: (entry: QueueEntry) => void
  /** Open Consultation for WAITING / IN_CONSULTATION visits. */
  onOpenConsultation?: (entry: QueueEntry) => void
  /**
   * Open Dispensing for READY_FOR_DISPENSING visits.
   * Also called for non-ready visits so the parent can show
   * "Finalize consultation first".
   */
  onOpenDispensing?: (entry: QueueEntry) => void
}

const FILTER_TABS: { id: QueueBoardFilter; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'WAITING', label: queueStatusShortLabel('WAITING') },
  { id: 'IN_CONSULTATION', label: queueStatusShortLabel('IN_CONSULTATION') },
  {
    id: 'READY_FOR_DISPENSING',
    label: queueStatusShortLabel('READY_FOR_DISPENSING'),
  },
  { id: 'COMPLETED', label: queueStatusShortLabel('COMPLETED') },
  { id: 'CANCELLED', label: queueStatusShortLabel('CANCELLED') },
]

function genderLabel(gender: QueueEntry['patient']['gender']): string {
  switch (gender) {
    case 'MALE':
      return 'M'
    case 'FEMALE':
      return 'F'
    case 'OTHER':
      return 'O'
  }
}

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

function hasVitals(vitals: Vitals): boolean {
  return Boolean(
    vitals.bp ||
      vitals.pulse ||
      vitals.weightKg ||
      vitals.tempC ||
      vitals.bloodSugar,
  )
}

function formatVitalsSummary(vitals: Vitals): string {
  if (!hasVitals(vitals)) {
    return 'No vitals recorded'
  }
  const parts: string[] = []
  if (vitals.bp) {
    parts.push(`BP ${vitals.bp}`)
  }
  if (vitals.pulse) {
    parts.push(`P ${vitals.pulse}`)
  }
  if (vitals.weightKg) {
    parts.push(`${vitals.weightKg} kg`)
  }
  if (vitals.tempC) {
    parts.push(`${vitals.tempC}°C`)
  }
  if (vitals.bloodSugar) {
    parts.push(`BS ${vitals.bloodSugar}`)
  }
  return parts.join(' · ')
}

function nextStatusActions(status: QueueStatus): QueueStatus[] {
  switch (status) {
    case 'WAITING':
      // Start consult is handled via onOpenConsultation (sets IN_CONSULTATION).
      return ['CANCELLED']
    case 'IN_CONSULTATION':
      // READY_FOR_DISPENSING comes only from Finalize consultation — not the board.
      return ['WAITING', 'CANCELLED']
    case 'READY_FOR_DISPENSING':
      // Do not send back to consultation from the board.
      return ['COMPLETED', 'CANCELLED']
    case 'COMPLETED':
      return []
    case 'CANCELLED':
      return ['WAITING']
  }
}

function shortStatusActionLabel(status: QueueStatus): string {
  switch (status) {
    case 'WAITING':
      return 'To waiting'
    case 'IN_CONSULTATION':
      return 'Start consult'
    case 'READY_FOR_DISPENSING':
      return 'To dispensing'
    case 'COMPLETED':
      return 'Complete'
    case 'CANCELLED':
      return 'Cancel'
  }
}

export function LiveQueueBoard({
  entries,
  isLoading = false,
  onEditVitals,
  onStatusChange,
  onViewHistory,
  onOpenConsultation,
  onOpenDispensing,
}: LiveQueueBoardProps) {
  const [filter, setFilter] = useState<QueueBoardFilter>('ALL')

  const counts = useMemo(() => {
    const next: Record<QueueBoardFilter, number> = {
      ALL: entries.length,
      WAITING: 0,
      IN_CONSULTATION: 0,
      READY_FOR_DISPENSING: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    }
    for (const entry of entries) {
      next[entry.status] += 1
    }
    return next
  }, [entries])

  const visibleEntries = useMemo(() => {
    if (filter === 'ALL') {
      return entries
    }
    return entries.filter((entry) => entry.status === filter)
  }, [entries, filter])

  return (
    <section className="cp-card" aria-label="Live queue board">
      <div className="border-b border-border px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="cp-section-title">Live queue</h2>
          <p className="text-sm text-muted">
            {isLoading ? 'Refreshing…' : `${entries.length} today`}
          </p>
        </div>
        <div
          className="mt-3 flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Queue status filter"
        >
          {FILTER_TABS.map((tab) => {
            const selected = filter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 ${
                  selected ? 'cp-chip-active' : 'cp-chip'
                }`}
              >
                {tab.label}
                <span
                  className={`tabular-nums ${
                    selected ? 'text-white/80' : 'text-muted'
                  }`}
                >
                  {counts[tab.id]}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {isLoading && entries.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted">
          Loading queue…
        </p>
      ) : null}

      {!isLoading && visibleEntries.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted">
          No patients in this filter.
        </p>
      ) : null}

      <ul className="divide-y divide-border">
        {visibleEntries.map((entry) => {
          const { patient, vitals } = entry
          const transitions = nextStatusActions(entry.status)
          const hasActiveConsultation = entries.some(
            (row) =>
              row.status === 'IN_CONSULTATION' && row.id !== entry.id,
          )
          const startConsultBlocked =
            entry.status === 'WAITING' && hasActiveConsultation

          return (
            <li key={entry.id} className="px-4 py-3">
              <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start lg:gap-4">
                <div className="min-w-0 space-y-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="inline-flex shrink-0 rounded-xl border border-accent bg-accent px-2.5 py-1 font-mono text-sm font-semibold text-white dark:text-slate-950">
                      {entry.tokenNumber}
                    </span>
                    <p className="min-w-0 truncate text-base font-semibold text-ink">
                      {patient.fullName}
                    </p>
                    <span className="shrink-0 text-sm text-muted">
                      {patient.age}y · {genderLabel(patient.gender)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-lg border border-border bg-canvas px-2 py-1 text-sm font-medium text-muted">
                      {visitTypeLabel(entry.visitType)}
                    </span>
                    <span
                      className={`rounded-lg border px-2 py-1 text-sm font-medium ${statusBadgeClass(entry.status)}`}
                    >
                      {queueStatusLabel(entry.status)}
                    </span>
                  </div>

                  <p className="inline-flex min-w-0 items-center gap-1.5 text-sm text-muted">
                    <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">
                      {formatVitalsSummary(vitals)}
                    </span>
                  </p>

                  {patient.allergies.length > 0 ||
                  patient.chronicConditions.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {patient.allergies.map((allergy) => (
                        <span
                          key={`${entry.id}-allergy-${allergy}`}
                          className="inline-flex max-w-full break-words rounded-lg border border-red-400 bg-red-50 px-2 py-1 text-sm font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100"
                        >
                          Allergy: {allergy}
                        </span>
                      ))}
                      {patient.chronicConditions.map((condition) => (
                        <span
                          key={`${entry.id}-chronic-${condition}`}
                          className="inline-flex max-w-full break-words rounded-lg border border-orange-400 bg-orange-50 px-2 py-1 text-sm font-medium text-orange-950 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-100"
                        >
                          {condition}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap content-start gap-2 lg:justify-end">
                  <button
                    type="button"
                    onClick={() => onEditVitals(entry)}
                    className="cp-btn"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    Edit vitals
                  </button>
                  <button
                    type="button"
                    onClick={() => onViewHistory(entry)}
                    className="cp-btn"
                  >
                    <History className="h-4 w-4" aria-hidden="true" />
                    History
                  </button>
                  {onOpenConsultation &&
                  (entry.status === 'WAITING' ||
                    entry.status === 'IN_CONSULTATION') ? (
                    <button
                      type="button"
                      disabled={startConsultBlocked}
                      title={
                        startConsultBlocked
                          ? 'Finish or park the current consultation first.'
                          : undefined
                      }
                      onClick={() => onOpenConsultation(entry)}
                      className="cp-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {entry.status === 'WAITING'
                        ? 'Start consult'
                        : 'Open consultation'}
                    </button>
                  ) : null}
                  {entry.status === 'WAITING' ||
                  entry.status === 'IN_CONSULTATION' ? (
                    <button
                      type="button"
                      onClick={() => onOpenDispensing?.(entry)}
                      className="cp-btn"
                    >
                      To dispensing
                    </button>
                  ) : null}
                  {entry.status === 'READY_FOR_DISPENSING' ? (
                    <button
                      type="button"
                      onClick={() => onOpenDispensing?.(entry)}
                      className="cp-btn-primary"
                    >
                      Open dispensing
                    </button>
                  ) : null}
                  {transitions.map((status) => (
                    <button
                      key={`${entry.id}-${status}`}
                      type="button"
                      onClick={() => onStatusChange(entry, status)}
                      className={
                        status === 'CANCELLED'
                          ? 'cp-btn-danger'
                          : status === 'COMPLETED'
                            ? 'cp-btn-primary !border-emerald-700 !bg-emerald-700 hover:!bg-emerald-800'
                            : 'cp-btn'
                      }
                    >
                      {shortStatusActionLabel(status)}
                    </button>
                  ))}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

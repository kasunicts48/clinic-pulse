import { Activity, ChevronDown, History, Pencil } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { QueueEntry, QueueStatus, Vitals } from '../../types/clinic'
import {
  queueStatusLabel,
  queueStatusShortLabel,
  visitTypeLabel,
} from '../../utils/displayLabels'
import {
  isSettledQueueStatus,
  sortQueueEntriesByPriority,
} from '../../utils/queueOrder'
import { SkeletonInline, SkeletonList } from '../ui/Skeleton'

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
      return 'border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-100'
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

function QueueBoardRow({
  entry,
  entries,
  subtle = false,
  onEditVitals,
  onStatusChange,
  onViewHistory,
  onOpenConsultation,
  onOpenDispensing,
}: {
  entry: QueueEntry
  entries: QueueEntry[]
  subtle?: boolean
  onEditVitals: (entry: QueueEntry) => void
  onStatusChange: (entry: QueueEntry, status: QueueStatus) => void
  onViewHistory: (entry: QueueEntry) => void
  onOpenConsultation?: (entry: QueueEntry) => void
  onOpenDispensing?: (entry: QueueEntry) => void
}) {
  const { patient, vitals } = entry
  const transitions = nextStatusActions(entry.status)
  const hasActiveConsultation = entries.some(
    (row) => row.status === 'IN_CONSULTATION' && row.id !== entry.id,
  )
  const startConsultBlocked =
    entry.status === 'WAITING' && hasActiveConsultation

  return (
    <li
      className={`cp-section-chrome ${
        subtle ? 'bg-surface-muted/40 opacity-80 dark:bg-surface-muted/20' : ''
      }`}
    >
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
                  className="inline-flex max-w-full items-center rounded-lg border border-red-400 bg-red-50 px-2 py-1 text-sm font-semibold whitespace-nowrap text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100"
                  title={`Allergy: ${allergy}`}
                >
                  <span className="truncate">Allergy: {allergy}</span>
                </span>
              ))}
              {patient.chronicConditions.map((condition) => (
                <span
                  key={`${entry.id}-chronic-${condition}`}
                  className="inline-flex max-w-full items-center rounded-lg border border-orange-400 bg-orange-50 px-2 py-1 text-sm font-medium whitespace-nowrap text-orange-950 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-100"
                  title={condition}
                >
                  <span className="truncate">{condition}</span>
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
  const [settledOpen, setSettledOpen] = useState(false)

  const orderedEntries = useMemo(
    () => sortQueueEntriesByPriority(entries),
    [entries],
  )

  const counts = useMemo(() => {
    const next: Record<QueueBoardFilter, number> = {
      ALL: orderedEntries.length,
      WAITING: 0,
      IN_CONSULTATION: 0,
      READY_FOR_DISPENSING: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    }
    for (const entry of orderedEntries) {
      next[entry.status] += 1
    }
    return next
  }, [orderedEntries])

  const { activeEntries, settledEntries, filteredEntries } = useMemo(() => {
    if (filter === 'ALL') {
      const active = orderedEntries.filter(
        (entry) => !isSettledQueueStatus(entry.status),
      )
      const settled = orderedEntries.filter((entry) =>
        isSettledQueueStatus(entry.status),
      )
      return {
        activeEntries: active,
        settledEntries: settled,
        filteredEntries: orderedEntries,
      }
    }
    const filtered = orderedEntries.filter((entry) => entry.status === filter)
    return {
      activeEntries: filtered,
      settledEntries: [] as QueueEntry[],
      filteredEntries: filtered,
    }
  }, [filter, orderedEntries])

  const rowProps = {
    entries: orderedEntries,
    onEditVitals,
    onStatusChange,
    onViewHistory,
    onOpenConsultation,
    onOpenDispensing,
  }

  return (
    <section className="cp-card" aria-label="Live queue board">
      <div className="border-b border-border cp-section-chrome">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="cp-section-title">Live queue</h2>
          <p className="text-sm text-muted">
            {isLoading ? (
              <SkeletonInline label="Refreshing queue" className="h-3 w-20" />
            ) : (
              `${entries.length} today`
            )}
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
        <SkeletonList rows={7} label="Loading queue" />
      ) : null}

      {!isLoading && filteredEntries.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted">
          No patients in this filter.
        </p>
      ) : null}

      {filter === 'ALL' ? (
        <>
          {activeEntries.length > 0 ? (
            <ul className="divide-y divide-border">
              {activeEntries.map((entry) => (
                <QueueBoardRow key={entry.id} entry={entry} {...rowProps} />
              ))}
            </ul>
          ) : !isLoading && settledEntries.length > 0 ? (
            <p className="px-4 py-4 text-sm text-muted">
              No active patients — completed and cancelled visits are below.
            </p>
          ) : null}

          {settledEntries.length > 0 ? (
            <div className="border-t border-border">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm font-medium text-muted transition hover:bg-surface-muted/60 hover:text-ink"
                aria-expanded={settledOpen}
                onClick={() => setSettledOpen((prev) => !prev)}
              >
                <span>
                  Completed & cancelled today ({settledEntries.length})
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 transition ${
                    settledOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
              {settledOpen ? (
                <ul className="divide-y divide-border border-t border-border">
                  {settledEntries.map((entry) => (
                    <QueueBoardRow
                      key={entry.id}
                      entry={entry}
                      subtle
                      {...rowProps}
                    />
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </>
      ) : (
        <ul className="divide-y divide-border">
          {filteredEntries.map((entry) => (
            <QueueBoardRow
              key={entry.id}
              entry={entry}
              subtle={isSettledQueueStatus(entry.status)}
              {...rowProps}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

import { Activity, History, Pencil } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { QueueEntry, QueueStatus, Vitals } from '../../types/clinic'

export type QueueBoardFilter = 'ALL' | QueueStatus

export interface LiveQueueBoardProps {
  entries: QueueEntry[]
  isLoading?: boolean
  onEditVitals: (entry: QueueEntry) => void
  onStatusChange: (entry: QueueEntry, status: QueueStatus) => void
  onViewHistory: (entry: QueueEntry) => void
}

const FILTER_TABS: { id: QueueBoardFilter; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'WAITING', label: 'Waiting' },
  { id: 'IN_CONSULTATION', label: 'In consult' },
  { id: 'READY_FOR_DISPENSING', label: 'Dispensing' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
]

const STATUS_LABELS: Record<QueueStatus, string> = {
  WAITING: 'Waiting',
  IN_CONSULTATION: 'In consultation',
  READY_FOR_DISPENSING: 'Ready for dispensing',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
}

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

function visitTypeLabel(visitType: QueueEntry['visitType']): string {
  return visitType === 'WALK_IN' ? 'Walk-in' : 'Appointment'
}

function statusBadgeClass(status: QueueStatus): string {
  switch (status) {
    case 'WAITING':
      return 'border-amber-200 bg-amber-50 text-amber-900'
    case 'IN_CONSULTATION':
      return 'border-sky-200 bg-sky-50 text-sky-900'
    case 'READY_FOR_DISPENSING':
      return 'border-teal-200 bg-teal-50 text-teal-900'
    case 'COMPLETED':
      return 'border-emerald-200 bg-emerald-50 text-emerald-900'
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
      return ['IN_CONSULTATION', 'CANCELLED']
    case 'IN_CONSULTATION':
      return ['READY_FOR_DISPENSING', 'WAITING', 'CANCELLED']
    case 'READY_FOR_DISPENSING':
      return ['COMPLETED', 'IN_CONSULTATION', 'CANCELLED']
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
    <section
      className="rounded-lg border border-border bg-surface shadow-sm"
      aria-label="Live queue board"
    >
      <div className="border-b border-border px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink">Live queue</h2>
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
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                  selected
                    ? 'border-accent bg-accent text-white dark:text-gray-950'
                    : 'border-border-strong bg-surface text-muted hover:bg-canvas'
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

          return (
            <li key={entry.id} className="px-4 py-3">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex rounded-md border border-accent bg-accent px-2 py-0.5 font-mono text-sm font-semibold text-white">
                      {entry.tokenNumber}
                    </span>
                    <p className="truncate text-base font-semibold text-ink">
                      {patient.fullName}
                    </p>
                    <span className="text-sm text-muted">
                      {patient.age}y · {genderLabel(patient.gender)}
                    </span>
                    <span className="rounded-lg border border-border bg-canvas px-2 py-1 text-sm font-medium text-muted">
                      {visitTypeLabel(entry.visitType)}
                    </span>
                    <span
                      className={`rounded-lg border px-2 py-1 text-sm font-medium ${statusBadgeClass(entry.status)}`}
                    >
                      {STATUS_LABELS[entry.status]}
                    </span>
                  </div>

                  <p className="inline-flex items-center gap-1.5 text-sm text-muted">
                    <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {formatVitalsSummary(vitals)}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {patient.allergies.map((allergy) => (
                      <span
                        key={`${entry.id}-allergy-${allergy}`}
                        className="inline-flex rounded-lg border border-red-400 bg-red-50 px-2 py-1 text-sm font-semibold text-red-900"
                      >
                        Allergy: {allergy}
                      </span>
                    ))}
                    {patient.chronicConditions.map((condition) => (
                      <span
                        key={`${entry.id}-chronic-${condition}`}
                        className="inline-flex rounded-lg border border-orange-400 bg-orange-50 px-2 py-1 text-sm font-medium text-orange-950"
                      >
                        {condition}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 lg:max-w-md lg:justify-end">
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
                            : 'cp-btn-primary'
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

import { useEffect, useId, useMemo, useState } from 'react'
import type { PrescriptionItem } from '../../types/clinic'
import type { PastPrescriptionSnapshot } from '../../types/clinicApi'
import { StatusBanner } from '../ui/StatusBanner'

export interface RepeatPrescriptionChooserProps {
  open: boolean
  prescriptions: PastPrescriptionSnapshot[]
  isLoading?: boolean
  errorMessage?: string | null
  onClose: () => void
  onApply: (input: {
    snapshot: PastPrescriptionSnapshot
    items: PrescriptionItem[]
    fillDiagnosis: boolean
  }) => void
}

function lineSummary(item: PrescriptionItem): string {
  const freq =
    item.frequency === 'CUSTOM'
      ? item.customFrequency || 'Custom'
      : item.frequency
  const meal = item.mealTiming.replace(/_/g, ' ').toLowerCase()
  return `${item.dosage} · ${freq} · ${item.durationDays}d · ${meal}`
}

/** Stable key for regimen identity (order-insensitive). */
function prescriptionFingerprint(snapshot: PastPrescriptionSnapshot): string {
  const lines = snapshot.items
    .map((item) =>
      [
        item.medicineName.trim().toLowerCase(),
        (item.genericName ?? '').trim().toLowerCase(),
        (item.strength ?? '').trim().toLowerCase(),
        item.dosage.trim().toLowerCase(),
        item.frequency,
        (item.customFrequency ?? '').trim().toLowerCase(),
        String(item.durationDays),
        item.mealTiming,
        (item.instructions ?? '').trim().toLowerCase(),
      ].join('|'),
    )
    .sort()
  return lines.join('||')
}

/** Keep first occurrence (API returns newest first); drop identical regimens. */
function dedupePastPrescriptions(
  prescriptions: PastPrescriptionSnapshot[],
): PastPrescriptionSnapshot[] {
  const seen = new Set<string>()
  const unique: PastPrescriptionSnapshot[] = []
  for (const row of prescriptions) {
    const key = prescriptionFingerprint(row)
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    unique.push(row)
  }
  return unique
}

export function RepeatPrescriptionChooser({
  open,
  prescriptions,
  isLoading = false,
  errorMessage = null,
  onClose,
  onApply,
}: RepeatPrescriptionChooserProps) {
  const titleId = useId()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedLineIds, setSelectedLineIds] = useState<string[]>([])
  const [fillDiagnosis, setFillDiagnosis] = useState(true)

  const uniquePrescriptions = useMemo(
    () => dedupePastPrescriptions(prescriptions),
    [prescriptions],
  )

  const selected = useMemo(
    () => uniquePrescriptions.find((row) => row.id === selectedId) ?? null,
    [uniquePrescriptions, selectedId],
  )

  useEffect(() => {
    if (!open) {
      return
    }
    const first = uniquePrescriptions[0]
    if (first) {
      setSelectedId(first.id)
      setSelectedLineIds(first.items.map((item) => item.id))
    } else {
      setSelectedId(null)
      setSelectedLineIds([])
    }
    setFillDiagnosis(true)
  }, [open, uniquePrescriptions])

  useEffect(() => {
    if (!open) {
      return
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) {
    return null
  }

  const selectedItems =
    selected?.items.filter((item) => selectedLineIds.includes(item.id)) ?? []

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label="Close repeat prescription chooser"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl"
      >
        <div className="border-b border-border px-5 py-4">
          <h2 id={titleId} className="text-base font-semibold text-ink">
            Repeat a past prescription
          </h2>
          <p className="mt-1 text-sm text-muted">
            Preview medicines, choose which lines to add, then merge into this
            chart (duplicates are skipped).
          </p>
        </div>

        <div className="grid min-h-0 flex-1 gap-0 overflow-hidden md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          <div className="min-h-0 overflow-y-auto border-b border-border md:border-r md:border-b-0">
            <p className="px-4 py-2 text-xs font-semibold tracking-wide text-muted uppercase">
              Past prescriptions
            </p>
            {isLoading ? (
              <p className="px-4 py-6 text-sm text-muted">Loading history…</p>
            ) : null}
            {!isLoading && uniquePrescriptions.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted">
                No past prescriptions with medicine lines for this patient.
              </p>
            ) : null}
            <ul className="divide-y divide-border">
              {uniquePrescriptions.map((row) => {
                const active = row.id === selectedId
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(row.id)
                        setSelectedLineIds(row.items.map((item) => item.id))
                      }}
                      className={`w-full px-4 py-3 text-left transition ${
                        active
                          ? 'bg-accent/10'
                          : 'hover:bg-surface-muted/70'
                      }`}
                      aria-pressed={active}
                    >
                      <p className="text-sm font-semibold text-ink">
                        {row.diagnosis || 'No diagnosis recorded'}
                      </p>
                      <p className="mt-1 text-xs text-ink-secondary">
                        {row.items.length} medicine
                        {row.items.length === 1 ? '' : 's'}
                        {row.items[0]
                          ? ` · e.g. ${row.items[0].medicineName}`
                          : ''}
                      </p>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="min-h-0 overflow-y-auto px-4 py-3">
            <p className="text-xs font-semibold tracking-wide text-muted uppercase">
              Preview & select lines
            </p>
            {!selected ? (
              <p className="mt-4 text-sm text-muted">
                Select a past prescription to preview its medicines.
              </p>
            ) : (
              <div className="mt-2 space-y-3">
                <div className="rounded-xl border border-border bg-canvas px-3 py-2.5">
                  <p className="text-sm font-semibold text-ink">
                    {selected.diagnosis || 'No diagnosis recorded'}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {selected.items.length} medicine
                    {selected.items.length === 1 ? '' : 's'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="cp-btn !min-h-8 text-xs"
                    onClick={() =>
                      setSelectedLineIds(selected.items.map((item) => item.id))
                    }
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    className="cp-btn !min-h-8 text-xs"
                    onClick={() => setSelectedLineIds([])}
                  >
                    Clear
                  </button>
                </div>

                <ul className="space-y-2">
                  {selected.items.map((item) => {
                    const checked = selectedLineIds.includes(item.id)
                    return (
                      <li key={item.id}>
                        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-surface px-3 py-2.5 hover:border-border-strong">
                          <input
                            type="checkbox"
                            className="mt-1 accent-accent"
                            checked={checked}
                            onChange={(event) => {
                              if (event.target.checked) {
                                setSelectedLineIds((prev) =>
                                  prev.includes(item.id)
                                    ? prev
                                    : [...prev, item.id],
                                )
                              } else {
                                setSelectedLineIds((prev) =>
                                  prev.filter((id) => id !== item.id),
                                )
                              }
                            }}
                          />
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold text-ink">
                              {item.medicineName}
                              {item.strength ? (
                                <span className="font-medium text-muted">
                                  {' '}
                                  {item.strength}
                                </span>
                              ) : null}
                            </span>
                            {item.genericName ? (
                              <span className="block text-xs text-muted">
                                {item.genericName}
                              </span>
                            ) : null}
                            <span className="mt-0.5 block text-xs text-ink-secondary">
                              {lineSummary(item)}
                            </span>
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>

                <label className="flex items-center gap-2 text-sm text-ink-secondary">
                  <input
                    type="checkbox"
                    className="accent-accent"
                    checked={fillDiagnosis}
                    onChange={(event) => setFillDiagnosis(event.target.checked)}
                  />
                  Fill empty diagnosis from this prescription
                </label>
              </div>
            )}
            {errorMessage ? (
              <StatusBanner
                className="mt-3"
                message={errorMessage}
                tone="error"
              />
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-3">
          <p className="text-xs text-muted">
            {selectedItems.length} line
            {selectedItems.length === 1 ? '' : 's'} selected
          </p>
          <div className="flex gap-2">
            <button type="button" className="cp-btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="cp-btn-primary"
              disabled={!selected || selectedItems.length === 0}
              onClick={() => {
                if (!selected || selectedItems.length === 0) {
                  return
                }
                onApply({
                  snapshot: selected,
                  items: selectedItems,
                  fillDiagnosis,
                })
              }}
            >
              Add to chart
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

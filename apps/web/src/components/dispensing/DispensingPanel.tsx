import { CheckCircle2, RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useConfirm } from '../../hooks/useConfirm'
import type {
  InventoryItem,
  PrescriptionItem,
  SubstitutionLogEntry,
  UserRole,
} from '../../types/clinic'
import type {
  DispenseSubstituteAction,
  DispensingJob,
} from '../../types/clinicApi'
import { formatDiagnoses } from '../../utils/diagnoses'
import {
  dispenseSourceLabel,
  userRoleLabel,
} from '../../utils/displayLabels'
import { SkeletonList } from '../ui/Skeleton'

export type SubstituteRequest = {
  consultationId: string
  prescriptionItemId: string
  action: DispenseSubstituteAction
  substitutedMedicineName?: string
  substitutedGenericName?: string
  substitutedStrength?: string
  reason: string
}

const SUBSTITUTE_REASON_OPTIONS: Record<
  DispenseSubstituteAction,
  readonly string[]
> = {
  REPLACE_IN_STOCK: [
    'Prescribed brand out of stock',
    'Insufficient quantity in stock',
    'Near-expiry batch avoided — used equivalent',
    'Same generic available in another brand',
    'Doctor approved therapeutic equivalent',
  ],
  MARK_OUTSIDE: [
    'Not available in clinic stock',
    'Patient prefers outside pharmacy',
    'Specialist / hospital supply advised',
    'Item not kept in dispensary',
    'Insurance / price preference for outside purchase',
  ],
  REMOVE: [
    'Patient declined this medicine',
    'Doctor cancelled this line',
    'Duplicate / entered in error',
    'Allergy or safety concern identified at counter',
    'Already taken / brought from home',
  ],
}

const CUSTOM_REASON_VALUE = '__CUSTOM__'

export interface DispensingPanelProps {
  jobs: DispensingJob[]
  inventory: InventoryItem[]
  substitutionLogs: SubstitutionLogEntry[]
  actorRole: Extract<UserRole, 'CLINIC_DOCTOR' | 'CLINIC_ASSISTANT'>
  preferredQueueEntryId?: string | null
  isLoading?: boolean
  isBusy?: boolean
  onSubstitute: (request: SubstituteRequest) => void
  onCompleteDispensing: (consultationId: string) => void
  onSelectQueueEntry?: (queueEntryId: string) => void
}

function RxLine({ item }: { item: PrescriptionItem }) {
  return (
    <div className="text-sm text-ink">
      <p className="font-medium">
        {item.medicineName}
        {item.strength ? ` ${item.strength}` : ''}
        {item.genericName ? (
          <span className="font-normal text-muted"> ({item.genericName})</span>
        ) : null}
      </p>
      <p className="text-sm text-muted">
        {item.dosage} · {item.frequency} · {item.durationDays}d · Qty{' '}
        {item.quantityToDispense}
      </p>
    </div>
  )
}

function stockForMedicine(
  inventory: InventoryItem[],
  item: PrescriptionItem,
): InventoryItem | undefined {
  const brand = item.medicineName.trim().toLowerCase()
  const generic = (item.genericName ?? '').trim().toLowerCase()
  const strength = (item.strength ?? '').trim().toLowerCase()
  const exact = inventory.find((stock) => {
    const stockBrand = stock.brandName.toLowerCase()
    const stockStrength = stock.strength.toLowerCase()
    return (
      stockBrand === brand &&
      (!strength || stockStrength === strength) &&
      stock.looseStockQuantity >= item.quantityToDispense
    )
  })
  if (exact) {
    return exact
  }
  return inventory.find((stock) => {
    const stockBrand = stock.brandName.toLowerCase()
    const stockGeneric = stock.genericName.toLowerCase()
    return (
      stockBrand === brand ||
      stockGeneric === brand ||
      (generic.length > 0 &&
        (stockGeneric === generic || stockBrand === generic))
    )
  })
}

/** In-stock equivalents: same generic preferred, enough qty, not the same brand+strength. */
function findInStockEquivalents(
  inventory: InventoryItem[],
  item: PrescriptionItem,
): InventoryItem[] {
  const brand = item.medicineName.trim().toLowerCase()
  const generic = (item.genericName ?? '').trim().toLowerCase()
  const strength = (item.strength ?? '').trim().toLowerCase()
  const qtyNeeded = item.quantityToDispense

  const candidates = inventory.filter((stock) => {
    if (stock.looseStockQuantity < qtyNeeded) {
      return false
    }
    const stockBrand = stock.brandName.toLowerCase()
    const stockGeneric = stock.genericName.toLowerCase()
    const stockStrength = stock.strength.toLowerCase()
    const sameExactLine =
      stockBrand === brand &&
      (!strength || stockStrength === strength)
    if (sameExactLine) {
      return false
    }
    if (generic) {
      return stockGeneric === generic
    }
    // No generic on Rx: still offer other brands that share the medicine name token.
    return (
      stockGeneric.includes(brand) ||
      brand.includes(stockGeneric) ||
      stockBrand !== brand
    )
  })

  return candidates.sort((a, b) => {
    const aGenericMatch =
      generic && a.genericName.toLowerCase() === generic ? 0 : 1
    const bGenericMatch =
      generic && b.genericName.toLowerCase() === generic ? 0 : 1
    if (aGenericMatch !== bGenericMatch) {
      return aGenericMatch - bGenericMatch
    }
    return b.looseStockQuantity - a.looseStockQuantity
  })
}

export function DispensingPanel({
  jobs,
  inventory,
  substitutionLogs,
  actorRole,
  preferredQueueEntryId = null,
  isLoading = false,
  isBusy = false,
  onSubstitute,
  onCompleteDispensing,
  onSelectQueueEntry,
}: DispensingPanelProps) {
  const confirm = useConfirm()
  const [activeConsultationId, setActiveConsultationId] = useState<string | null>(
    null,
  )
  const [substitutingItemId, setSubstitutingItemId] = useState<string | null>(
    null,
  )
  const [substituteInventoryId, setSubstituteInventoryId] = useState('')
  const [substituteReasonOption, setSubstituteReasonOption] = useState('')
  const [substituteCustomReason, setSubstituteCustomReason] = useState('')
  const [substituteMode, setSubstituteMode] = useState<
    'REPLACE_IN_STOCK' | 'MARK_OUTSIDE' | 'REMOVE'
  >('REPLACE_IN_STOCK')

  const resetSubstituteForm = () => {
    setSubstitutingItemId(null)
    setSubstituteInventoryId('')
    setSubstituteReasonOption('')
    setSubstituteCustomReason('')
    setSubstituteMode('REPLACE_IN_STOCK')
  }

  const resolvedSubstituteReason =
    substituteReasonOption === CUSTOM_REASON_VALUE
      ? substituteCustomReason.trim()
      : substituteReasonOption.trim()

  useEffect(() => {
    if (!preferredQueueEntryId || jobs.length === 0) {
      return
    }
    const match = jobs.find(
      (job) => job.queueEntry.id === preferredQueueEntryId,
    )
    if (match) {
      setActiveConsultationId(match.consultation.id)
    }
  }, [preferredQueueEntryId, jobs])

  const activeJob = useMemo(() => {
    if (jobs.length === 0) {
      return null
    }
    if (preferredQueueEntryId) {
      const preferred = jobs.find(
        (job) => job.queueEntry.id === preferredQueueEntryId,
      )
      if (preferred) {
        return preferred
      }
    }
    return (
      jobs.find((job) => job.consultation.id === activeConsultationId) ?? jobs[0]
    )
  }, [jobs, activeConsultationId, preferredQueueEntryId])

  const chronologicalLogs = useMemo(
    () =>
      [...substitutionLogs].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      ),
    [substitutionLogs],
  )

  const inStockAlternatives = useMemo(() => {
    if (!activeJob || !substitutingItemId) {
      return []
    }
    const current = activeJob.consultation.items.find(
      (item) => item.id === substitutingItemId,
    )
    if (!current) {
      return []
    }
    return findInStockEquivalents(inventory, current)
  }, [activeJob, substitutingItemId, inventory])

  useEffect(() => {
    if (!substitutingItemId) {
      return
    }
    if (inStockAlternatives.length === 0) {
      setSubstituteMode((prev) => {
        if (prev === 'REPLACE_IN_STOCK') {
          setSubstituteReasonOption('')
          setSubstituteCustomReason('')
          return 'MARK_OUTSIDE'
        }
        return prev
      })
      setSubstituteInventoryId('')
      return
    }
    setSubstituteMode((prev) =>
      prev === 'MARK_OUTSIDE' || prev === 'REMOVE' ? prev : 'REPLACE_IN_STOCK',
    )
  }, [substitutingItemId, inStockAlternatives.length])

  if (isLoading) {
    return (
      <div className="rounded-lg border border-border bg-surface">
        <SkeletonList rows={5} label="Loading dispensing queue" />
      </div>
    )
  }

  if (jobs.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border-strong bg-surface px-4 py-10 text-center text-sm text-muted">
        No patients ready for dispensing.
      </p>
    )
  }

  const inHouseItems =
    activeJob?.consultation.items.filter(
      (item) => item.dispenseSource === 'IN_HOUSE',
    ) ?? []
  const outsideItems =
    activeJob?.consultation.items.filter(
      (item) => item.dispenseSource === 'OUTSIDE_PHARMACY',
    ) ?? []

  return (
    <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="cp-card overflow-hidden">
        <div className="border-b border-border cp-section-chrome">
          <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">
            Ready to dispense
          </h2>
        </div>
        <ul className="divide-y divide-border">
          {jobs.map((job) => {
            const selected =
              (activeJob?.consultation.id ?? '') === job.consultation.id
            return (
              <li key={job.consultation.id}>
                <button
                  type="button"
                  onClick={() => {
                    setActiveConsultationId(job.consultation.id)
                    onSelectQueueEntry?.(job.queueEntry.id)
                    setSubstitutingItemId(null)
                    setSubstituteInventoryId('')
                    setSubstituteReasonOption('')
                  }}
                  className={`w-full cursor-pointer cp-section-chrome text-left text-sm transition duration-200 active:scale-[0.99] ${
                    selected
                      ? 'bg-accent text-white dark:text-slate-950'
                      : 'text-ink hover:bg-surface-muted'
                  }`}
                >
                  <p className="font-mono text-xs opacity-80">
                    {job.queueEntry.tokenNumber}
                  </p>
                  <p className="font-medium">{job.queueEntry.patient.fullName}</p>
                  <p
                    className={`text-sm ${selected ? 'text-white/70' : 'text-muted'}`}
                  >
                    {job.alreadyDispensed ? 'Dispensed' : 'Pending pick-up'}
                  </p>
                </button>
              </li>
            )
          })}
        </ul>
      </aside>

      {activeJob ? (
        <section className="space-y-4">
          <header className="cp-card cp-section-chrome">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div>
                <h2 className="text-base font-bold tracking-tight text-ink">
                  {activeJob.queueEntry.patient.fullName}{' '}
                  <span className="font-mono text-sm font-semibold text-muted">
                    {activeJob.queueEntry.tokenNumber}
                  </span>
                </h2>
                <p className="text-sm text-muted">
                  {formatDiagnoses(
                    activeJob.consultation.diagnosis,
                    activeJob.consultation.additionalDiagnoses,
                  ) || 'No diagnosis'}{' '}
                  · Acting as {userRoleLabel(actorRole)}
                </p>
              </div>
              <button
                type="button"
                disabled={isBusy || activeJob.alreadyDispensed}
                onClick={() => {
                  void (async () => {
                    const inHouseCount = activeJob.consultation.items.filter(
                      (item) => item.dispenseSource === 'IN_HOUSE',
                    ).length
                    const ok = await confirm({
                      title: 'Complete dispensing?',
                      description:
                        inHouseCount > 0
                          ? `Mark dispensing complete for ${activeJob.queueEntry.patient.fullName}. ${inHouseCount} in-house item(s) will deduct clinic stock when billed.`
                          : `Mark dispensing complete for ${activeJob.queueEntry.patient.fullName}.`,
                      confirmLabel: 'Complete dispensing',
                      tone: 'primary',
                    })
                    if (!ok) return
                    onCompleteDispensing(activeJob.consultation.id)
                  })()
                }}
                className="cp-btn-primary disabled:border-border-strong disabled:bg-surface-muted"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {activeJob.alreadyDispensed
                  ? 'Already dispensed'
                  : 'Complete dispensing'}
              </button>
            </div>
          </header>

          <div className="cp-card cp-section-chrome border-accent/30 bg-accent-soft">
            <h3 className="text-xs font-semibold tracking-wider text-ink uppercase">
              In-house dispensary items
            </h3>
            {inHouseItems.length === 0 ? (
              <p className="mt-2 text-sm text-ink-secondary">
                No in-house items.
              </p>
            ) : (
              <ul className="mt-2 space-y-3">
                {inHouseItems.map((item) => {
                  const stock = stockForMedicine(inventory, item)
                  const unavailable =
                    !stock || stock.looseStockQuantity < item.quantityToDispense
                  const isSubstituting = substitutingItemId === item.id

                  return (
                    <li
                      key={item.id}
                      className="rounded-md border border-border bg-surface px-3 py-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <RxLine item={item} />
                        <div className="text-right text-sm">
                          {stock ? (
                            <p
                              className={
                                unavailable
                                  ? 'font-semibold text-red-700'
                                  : 'text-ink-secondary'
                              }
                            >
                              Stock: {stock.looseStockQuantity} {stock.looseUnit}
                              {unavailable ? ' — short / unavailable' : ''}
                            </p>
                          ) : (
                            <p className="font-semibold text-red-700">
                              No inventory match
                            </p>
                          )}
                          <button
                            type="button"
                            disabled={isBusy || activeJob.alreadyDispensed}
                            onClick={() => {
                              setSubstitutingItemId(item.id)
                              setSubstituteInventoryId('')
                              setSubstituteReasonOption('')
                              setSubstituteCustomReason('')
                              setSubstituteMode('REPLACE_IN_STOCK')
                            }}
                            className="mt-1 inline-flex items-center gap-1 rounded border border-border-strong bg-canvas px-2 py-1 font-medium text-ink-secondary hover:bg-surface disabled:opacity-50"
                          >
                            <RefreshCw className="h-3 w-3" aria-hidden="true" />
                            {unavailable ? 'Resolve stock' : 'Substitute'}
                          </button>
                        </div>
                      </div>

                      {isSubstituting ? (
                        <div className="mt-3 space-y-2 rounded border border-amber-300 bg-amber-50 p-2">
                          <p className="text-sm font-semibold text-amber-950">
                            Resolve dispensing for this line
                          </p>
                          <p className="text-xs text-amber-900/80">
                            Prefer an in-stock equivalent. If none fit, mark as
                            outside pharmacy / take-out or remove the line.
                          </p>

                          <div
                            className="flex flex-wrap gap-1.5"
                            role="tablist"
                            aria-label="Substitution action"
                          >
                            {(
                              [
                                ['REPLACE_IN_STOCK', 'In-stock equivalent'],
                                ['MARK_OUTSIDE', 'Outside / take-out'],
                                ['REMOVE', 'Remove line'],
                              ] as const
                            ).map(([mode, label]) => (
                              <button
                                key={mode}
                                type="button"
                                role="tab"
                                aria-selected={substituteMode === mode}
                                disabled={
                                  mode === 'REPLACE_IN_STOCK' &&
                                  inStockAlternatives.length === 0
                                }
                                onClick={() => {
                                  setSubstituteMode(mode)
                                  setSubstituteReasonOption('')
                                  setSubstituteCustomReason('')
                                  if (mode !== 'REPLACE_IN_STOCK') {
                                    setSubstituteInventoryId('')
                                  }
                                }}
                                className={
                                  substituteMode === mode
                                    ? 'cp-chip-active'
                                    : 'cp-chip disabled:opacity-50'
                                }
                              >
                                {label}
                                {mode === 'REPLACE_IN_STOCK'
                                  ? ` (${inStockAlternatives.length})`
                                  : ''}
                              </button>
                            ))}
                          </div>

                          {substituteMode === 'REPLACE_IN_STOCK' ? (
                            inStockAlternatives.length === 0 ? (
                              <p className="rounded border border-amber-200 bg-surface px-2 py-2 text-sm text-amber-950">
                                No in-stock equivalents with enough quantity.
                                Choose outside pharmacy or remove this line.
                              </p>
                            ) : (
                              <select
                                value={substituteInventoryId}
                                onChange={(event) =>
                                  setSubstituteInventoryId(event.target.value)
                                }
                                className="w-full rounded border border-border-strong bg-surface px-2 py-1.5 text-sm"
                              >
                                <option value="">Select in-stock equivalent…</option>
                                {inStockAlternatives.map((alt) => (
                                  <option key={alt.id} value={alt.id}>
                                    {alt.brandName} {alt.strength} (
                                    {alt.genericName}) — {alt.looseStockQuantity}{' '}
                                    {alt.looseUnit}
                                  </option>
                                ))}
                              </select>
                            )
                          ) : null}

                          {substituteMode === 'MARK_OUTSIDE' ? (
                            <p className="text-sm text-amber-950">
                              This line will move to outside pharmacy / take-out
                              and will not deduct clinic stock.
                            </p>
                          ) : null}
                          {substituteMode === 'REMOVE' ? (
                            <p className="text-sm text-amber-950">
                              This prescription line will be removed from the
                              dispensary list after confirmation.
                            </p>
                          ) : null}

                          <label className="block text-xs font-medium text-amber-950">
                            Reason
                            <select
                              value={substituteReasonOption}
                              onChange={(event) =>
                                setSubstituteReasonOption(event.target.value)
                              }
                              className="mt-1 w-full rounded border border-border-strong bg-surface px-2 py-1.5 text-sm text-ink"
                            >
                              <option value="">Select reason…</option>
                              {SUBSTITUTE_REASON_OPTIONS[substituteMode].map(
                                (option) => (
                                  <option key={option} value={option}>
                                    {option}
                                  </option>
                                ),
                              )}
                              <option value={CUSTOM_REASON_VALUE}>Other…</option>
                            </select>
                          </label>
                          {substituteReasonOption === CUSTOM_REASON_VALUE ? (
                            <textarea
                              value={substituteCustomReason}
                              onChange={(event) =>
                                setSubstituteCustomReason(event.target.value)
                              }
                              rows={2}
                              placeholder="Enter custom reason (visible to the doctor)…"
                              className="w-full rounded border border-border-strong bg-surface px-2 py-1.5 text-sm"
                            />
                          ) : null}
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={resetSubstituteForm}
                              className="rounded border border-border-strong bg-surface px-3 py-1.5 text-sm font-medium text-ink-secondary"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={
                                isBusy ||
                                !resolvedSubstituteReason ||
                                (substituteMode === 'REPLACE_IN_STOCK' &&
                                  !substituteInventoryId)
                              }
                              onClick={() => {
                                void (async () => {
                                  const reason = resolvedSubstituteReason
                                  if (!reason) {
                                    return
                                  }

                                  if (substituteMode === 'REPLACE_IN_STOCK') {
                                    const chosen = inventory.find(
                                      (entry) =>
                                        entry.id === substituteInventoryId,
                                    )
                                    if (!chosen) {
                                      return
                                    }
                                    onSubstitute({
                                      consultationId: activeJob.consultation.id,
                                      prescriptionItemId: item.id,
                                      action: 'REPLACE_IN_STOCK',
                                      substitutedMedicineName: chosen.brandName,
                                      substitutedGenericName: chosen.genericName,
                                      substitutedStrength: chosen.strength,
                                      reason,
                                    })
                                    resetSubstituteForm()
                                    return
                                  }

                                  if (substituteMode === 'MARK_OUTSIDE') {
                                    const ok = await confirm({
                                      title: 'Mark as outside pharmacy?',
                                      description: `${item.medicineName} will be take-out / outside pharmacy and will not use clinic stock.`,
                                      confirmLabel: 'Mark outside',
                                      tone: 'primary',
                                    })
                                    if (!ok) return
                                    onSubstitute({
                                      consultationId: activeJob.consultation.id,
                                      prescriptionItemId: item.id,
                                      action: 'MARK_OUTSIDE',
                                      reason,
                                    })
                                    resetSubstituteForm()
                                    return
                                  }

                                  const ok = await confirm({
                                    title: 'Remove this prescription line?',
                                    description: `${item.medicineName} will be removed from dispensing. This cannot be undone from the board.`,
                                    confirmLabel: 'Remove line',
                                    tone: 'danger',
                                  })
                                  if (!ok) return
                                  onSubstitute({
                                    consultationId: activeJob.consultation.id,
                                    prescriptionItemId: item.id,
                                    action: 'REMOVE',
                                    reason,
                                  })
                                  resetSubstituteForm()
                                })()
                              }}
                              className="rounded border border-accent bg-accent px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                            >
                              {substituteMode === 'REPLACE_IN_STOCK'
                                ? 'Record substitution'
                                : substituteMode === 'MARK_OUTSIDE'
                                  ? 'Confirm outside / take-out'
                                  : 'Confirm remove'}
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <div className="cp-card cp-section-chrome bg-canvas/80">
            <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
              Outside pharmacy (do not deduct clinic stock)
            </h3>
            {outsideItems.length === 0 ? (
              <p className="mt-2 text-sm text-muted">
                No outside-pharmacy items on this prescription.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {outsideItems.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-md border border-dashed border-border-strong bg-surface px-3 py-2"
                  >
                    <RxLine item={item} />
                    <p className="mt-1 text-sm font-semibold text-muted">
                      {dispenseSourceLabel('OUTSIDE_PHARMACY')}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="cp-card">
            <div className="border-b border-border cp-section-chrome">
              <h3 className="cp-section-title">Substitution log</h3>
              <p className="text-sm text-muted">
                Chronological record visible to the doctor
              </p>
            </div>
            {chronologicalLogs.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted">
                No substitutions recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="border-b border-border bg-canvas text-sm text-muted uppercase">
                    <tr>
                      <th className="px-3 py-2 font-semibold">When</th>
                      <th className="px-3 py-2 font-semibold">Original</th>
                      <th className="px-3 py-2 font-semibold">Outcome</th>
                      <th className="px-3 py-2 font-semibold">Reason</th>
                      <th className="px-3 py-2 font-semibold">By role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {chronologicalLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-3 py-2 whitespace-nowrap text-sm text-muted">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-ink">
                          {log.originalMedicine}
                        </td>
                        <td className="px-3 py-2 text-ink">
                          {log.substitutedMedicine}
                        </td>
                        <td className="px-3 py-2 text-ink-secondary">{log.reason}</td>
                        <td className="px-3 py-2.5 text-sm text-muted">
                          {userRoleLabel(log.substitutedByRole)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      ) : null}
    </div>
  )
}

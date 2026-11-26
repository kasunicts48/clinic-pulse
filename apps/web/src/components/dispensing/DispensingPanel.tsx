import { CheckCircle2, RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useConfirm } from '../../hooks/useConfirm'
import type {
  InventoryItem,
  PrescriptionItem,
  SubstitutionLogEntry,
  UserRole,
} from '../../types/clinic'
import type { DispensingJob } from '../../types/clinicApi'
import { formatDiagnoses } from '../../utils/diagnoses'
import {
  dispenseSourceLabel,
  userRoleLabel,
} from '../../utils/displayLabels'

export type SubstituteRequest = {
  consultationId: string
  prescriptionItemId: string
  substitutedMedicineName: string
  substitutedGenericName?: string
  substitutedStrength?: string
  reason: string
}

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
  const [substitutingItemId, setSubstitutingItemId] = useState<string | null>(null)
  const [substituteInventoryId, setSubstituteInventoryId] = useState('')
  const [substituteReason, setSubstituteReason] = useState('')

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
    const currentGeneric = (current.genericName ?? '').toLowerCase()
    return inventory.filter((stock) => {
      if (stock.looseStockQuantity <= 0) {
        return false
      }
      if (!currentGeneric) {
        return true
      }
      return stock.genericName.toLowerCase() === currentGeneric
    })
  }, [activeJob, substitutingItemId, inventory])

  if (isLoading) {
    return (
      <p className="rounded-lg border border-border bg-surface px-4 py-8 text-center text-sm text-muted">
        Loading dispensing queue…
      </p>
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
        <div className="border-b border-border px-4 py-3.5">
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
                    setSubstituteReason('')
                  }}
                  className={`w-full cursor-pointer px-4 py-3 text-left text-sm transition duration-200 active:scale-[0.99] ${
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
        <section className="space-y-3.5">
          <header className="cp-card px-4 py-3">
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

          <div className="cp-card border-teal-200/80 bg-teal-50/50 px-4 py-3 dark:border-teal-900 dark:bg-teal-950/20">
            <h3 className="text-xs font-semibold tracking-wider text-teal-900 uppercase dark:text-teal-200">
              In-house dispensary items
            </h3>
            {inHouseItems.length === 0 ? (
              <p className="mt-2 text-sm text-teal-900/80">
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
                      className="rounded-md border border-teal-200 bg-surface px-3 py-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <RxLine item={item} />
                        <div className="text-right text-sm">
                          {stock ? (
                            <p
                              className={
                                unavailable
                                  ? 'font-semibold text-red-700'
                                  : 'text-teal-800'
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
                              setSubstituteReason('')
                            }}
                            className="mt-1 inline-flex items-center gap-1 rounded border border-border-strong bg-canvas px-2 py-1 font-medium text-ink-secondary hover:bg-surface disabled:opacity-50"
                          >
                            <RefreshCw className="h-3 w-3" aria-hidden="true" />
                            Substitute
                          </button>
                        </div>
                      </div>

                      {isSubstituting ? (
                        <div className="mt-3 space-y-2 rounded border border-amber-300 bg-amber-50 p-2">
                          <p className="text-sm font-semibold text-amber-950">
                            Substitute with in-stock equivalent (reason required)
                          </p>
                          <select
                            value={substituteInventoryId}
                            onChange={(event) =>
                              setSubstituteInventoryId(event.target.value)
                            }
                            className="w-full rounded border border-border-strong bg-surface px-2 py-1.5 text-sm"
                          >
                            <option value="">Select stock item…</option>
                            {inStockAlternatives.map((alt) => (
                              <option key={alt.id} value={alt.id}>
                                {alt.brandName} {alt.strength} ({alt.genericName})
                                — {alt.looseStockQuantity} {alt.looseUnit}
                              </option>
                            ))}
                          </select>
                          <textarea
                            value={substituteReason}
                            onChange={(event) =>
                              setSubstituteReason(event.target.value)
                            }
                            rows={2}
                            placeholder="Reason visible to the doctor…"
                            className="w-full rounded border border-border-strong bg-surface px-2 py-1.5 text-sm"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setSubstitutingItemId(null)}
                              className="rounded border border-border-strong bg-surface px-3 py-1.5 text-sm font-medium text-ink-secondary"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={
                                isBusy ||
                                !substituteInventoryId ||
                                !substituteReason.trim()
                              }
                              onClick={() => {
                                const chosen = inventory.find(
                                  (entry) => entry.id === substituteInventoryId,
                                )
                                if (!chosen) {
                                  return
                                }
                                onSubstitute({
                                  consultationId: activeJob.consultation.id,
                                  prescriptionItemId: item.id,
                                  substitutedMedicineName: chosen.brandName,
                                  substitutedGenericName: chosen.genericName,
                                  substitutedStrength: chosen.strength,
                                  reason: substituteReason.trim(),
                                })
                                setSubstitutingItemId(null)
                                setSubstituteInventoryId('')
                                setSubstituteReason('')
                              }}
                              className="rounded border border-accent bg-accent px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                            >
                              Record substitution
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

          <div className="cp-card bg-canvas/80 px-4 py-3">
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
            <div className="border-b border-border px-5 py-3.5">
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
                      <th className="px-3 py-2 font-semibold">Substituted</th>
                      <th className="px-3 py-2 font-semibold">Reason</th>
                      <th className="px-3 py-2 font-semibold">By</th>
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

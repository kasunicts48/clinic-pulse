import { Search, X } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import type {
  ImportCatalogResult,
  InventoryItem,
  MasterDrugCatalogItem,
} from '../../types/clinic'
import { SkeletonList } from '../ui/Skeleton'

const CATALOG_BATCH = 'CATALOG'

export type CatalogPreviewStatus = 'NEW' | 'IN_INVENTORY' | 'WILL_SKIP'

export type CatalogPreviewRow = {
  item: MasterDrugCatalogItem
  status: CatalogPreviewStatus
}

type StatusFilter = 'ALL' | CatalogPreviewStatus

export interface CatalogImportPreviewModalProps {
  open: boolean
  catalog: MasterDrugCatalogItem[]
  inventory: InventoryItem[]
  isLoading?: boolean
  isImporting?: boolean
  importResult?: ImportCatalogResult | null
  importError?: string | null
  onClose: () => void
  onConfirmImport: (catalogItemIds: string[]) => void
}

function medicineKey(brand: string, generic: string, strength: string): string {
  return `${brand}|${generic}|${strength}`.trim().toLowerCase()
}

function buildPreviewRows(
  catalog: MasterDrugCatalogItem[],
  inventory: InventoryItem[],
): CatalogPreviewRow[] {
  const inventoryKeys = new Set(
    inventory.map((item) =>
      medicineKey(item.brandName, item.genericName, item.strength),
    ),
  )
  const skipKeys = new Set(
    inventory
      .filter((item) => item.batchNumber.trim().toUpperCase() === CATALOG_BATCH)
      .map((item) => item.brandName.trim().toLowerCase()),
  )

  return catalog
    .filter((item) => item.isActive)
    .map((item) => {
      const willSkip = skipKeys.has(item.brandName.trim().toLowerCase())
      const inInventory = inventoryKeys.has(
        medicineKey(item.brandName, item.genericName, item.strength),
      )
      const status: CatalogPreviewStatus = willSkip
        ? 'WILL_SKIP'
        : inInventory
          ? 'IN_INVENTORY'
          : 'NEW'
      return { item, status }
    })
    .sort((a, b) => a.item.brandName.localeCompare(b.item.brandName))
}

function statusLabel(status: CatalogPreviewStatus): string {
  switch (status) {
    case 'NEW':
      return 'New'
    case 'IN_INVENTORY':
      return 'In inventory'
    case 'WILL_SKIP':
      return 'Will skip'
  }
}

function statusClass(status: CatalogPreviewStatus): string {
  switch (status) {
    case 'NEW':
      return 'border-emerald-200 bg-success-soft text-success'
    case 'IN_INVENTORY':
      return 'border-border bg-canvas text-ink-secondary'
    case 'WILL_SKIP':
      return 'border-amber-200 bg-amber-50 text-amber-900'
  }
}

export function CatalogImportPreviewModal({
  open,
  catalog,
  inventory,
  isLoading = false,
  isImporting = false,
  importResult = null,
  importError = null,
  onClose,
  onConfirmImport,
}: CatalogImportPreviewModalProps) {
  const titleId = useId()
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')

  useEffect(() => {
    if (!open) {
      return
    }
    setQuery('')
    setStatusFilter('ALL')
  }, [open])

  useEffect(() => {
    if (!open) {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isImporting) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, isImporting, onClose])

  const rows = useMemo(
    () => buildPreviewRows(catalog, inventory),
    [catalog, inventory],
  )

  const counts = useMemo(() => {
    let neu = 0
    let inInventory = 0
    let willSkip = 0
    for (const row of rows) {
      if (row.status === 'NEW') neu += 1
      else if (row.status === 'IN_INVENTORY') inInventory += 1
      else willSkip += 1
    }
    return { total: rows.length, neu, inInventory, willSkip }
  }, [rows])

  const filteredRows = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) {
        return false
      }
      if (!normalized) {
        return true
      }
      const haystack = [
        row.item.brandName,
        row.item.genericName,
        row.item.strength,
        row.item.dosageForm,
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(normalized)
    })
  }, [rows, query, statusFilter])

  if (!open) {
    return null
  }

  const showResult = Boolean(importResult) || Boolean(importError)

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label="Close catalog import preview"
        disabled={isImporting}
        onClick={() => {
          if (!isImporting) {
            onClose()
          }
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex max-h-[92vh] w-full max-w-3xl flex-col rounded-t-2xl border border-border bg-surface shadow-xl sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-ink">
              {showResult ? 'Catalog import summary' : 'Import baseline catalog'}
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              {showResult
                ? 'Review what was imported, skipped, or failed.'
                : 'Preview medicines that will be added to clinic inventory.'}
            </p>
          </div>
          <button
            type="button"
            className="cp-btn-ghost"
            disabled={isImporting}
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {showResult && importResult ? (
          <div className="space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <SummaryTile label="Requested" value={importResult.requested} />
              <SummaryTile
                label="Imported"
                value={importResult.imported}
                tone="success"
              />
              <SummaryTile
                label="Skipped"
                value={importResult.skipped}
                tone="warn"
              />
              <SummaryTile
                label="Failed"
                value={importResult.failed ?? 0}
                tone="danger"
              />
            </div>
            <p className="text-sm text-muted">
              Batch <span className="font-mono text-ink">{importResult.batchNumber}</span>
              {' · '}
              Expiry placeholder {importResult.expiryDate}. Existing catalog-batch
              matches were skipped; inactive or missing catalog IDs are failed.
            </p>
            <div className="flex justify-end">
              <button type="button" className="cp-btn-primary" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        ) : showResult && importError ? (
          <div className="space-y-4 px-4 py-4 sm:px-5">
            <p className="rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
              {importError}
            </p>
            <div className="flex justify-end">
              <button type="button" className="cp-btn" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-3 border-b border-border px-4 py-3 sm:px-5">
              <div className="flex flex-wrap gap-2 text-sm">
                <CountChip label="Total" value={counts.total} />
                <CountChip label="New" value={counts.neu} tone="success" />
                <CountChip
                  label="In inventory"
                  value={counts.inInventory}
                />
                <CountChip
                  label="Will skip"
                  value={counts.willSkip}
                  tone="warn"
                />
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative min-w-0 flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search brand, generic, strength…"
                    className="cp-input pl-9"
                    disabled={isLoading || isImporting}
                  />
                </div>
                <div
                  className="flex flex-wrap gap-1.5"
                  role="tablist"
                  aria-label="Catalog status filter"
                >
                  {(
                    [
                      ['ALL', 'All'],
                      ['NEW', 'New'],
                      ['IN_INVENTORY', 'In inventory'],
                      ['WILL_SKIP', 'Will skip'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={statusFilter === id}
                      disabled={isLoading || isImporting}
                      onClick={() => setStatusFilter(id)}
                      className={
                        statusFilter === id ? 'cp-chip-active' : 'cp-chip'
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2 sm:px-5">
              {isLoading ? (
                <SkeletonList rows={8} label="Loading catalog preview" />
              ) : filteredRows.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">
                  {rows.length === 0
                    ? 'No active catalog medicines available.'
                    : 'No medicines match this search/filter.'}
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {filteredRows.map(({ item, status }) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-start justify-between gap-2 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">
                          {item.brandName}{' '}
                          <span className="font-normal text-muted">
                            {item.strength}
                          </span>
                        </p>
                        <p className="text-xs text-muted">
                          {item.genericName} · {item.dosageForm}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 rounded-lg border px-2 py-0.5 text-xs font-semibold ${statusClass(status)}`}
                      >
                        {statusLabel(status)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 sm:px-5">
              <p className="text-xs text-muted">
                Import adds zero-stock rows for new items. Matching{' '}
                <span className="font-mono">CATALOG</span> batch rows are skipped.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="cp-btn"
                  disabled={isImporting}
                  onClick={onClose}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="cp-btn-primary"
                  disabled={
                    isLoading || isImporting || rows.length === 0
                  }
                  onClick={() =>
                    onConfirmImport(rows.map((row) => row.item.id))
                  }
                >
                  {isImporting
                    ? 'Importing…'
                    : `Confirm import (${counts.total})`}
                </button>
              </div>
            </footer>
          </>
        )}
      </div>
    </div>
  )
}

function CountChip({
  label,
  value,
  tone = 'neutral',
}: {
  label: string
  value: number
  tone?: 'neutral' | 'success' | 'warn'
}) {
  const toneClass =
    tone === 'success'
      ? 'border-emerald-200 bg-success-soft text-success'
      : tone === 'warn'
        ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100'
        : 'border-border bg-canvas text-ink-secondary'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${toneClass}`}
    >
      {label}
      <span className="cp-tabular">{value}</span>
    </span>
  )
}

function SummaryTile({
  label,
  value,
  tone = 'neutral',
}: {
  label: string
  value: number
  tone?: 'neutral' | 'success' | 'warn' | 'danger'
}) {
  const toneClass =
    tone === 'success'
      ? 'border-emerald-200 bg-success-soft text-success'
      : tone === 'warn'
        ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100'
        : tone === 'danger'
          ? 'border-danger/30 bg-danger-soft text-danger'
          : 'border-border bg-canvas text-ink'
  return (
    <div className={`rounded-xl border px-3 py-2 ${toneClass}`}>
      <p className="text-xs font-medium opacity-80">{label}</p>
      <p className="cp-tabular text-xl font-semibold">{value}</p>
    </div>
  )
}

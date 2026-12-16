import type { InventoryItem } from '../../types/clinic'
import { SkeletonTable } from '../ui/Skeleton'
import {
  formatLkr,
  formatPackLooseBreakdown,
  getExpiryRisk,
  isLowStock,
  type ExpiryRiskLevel,
} from '../../utils/inventoryStock'

export interface InventoryStockTableProps {
  items: InventoryItem[]
  isLoading?: boolean
  isArchiveBusy?: boolean
  onEditItem: (item: InventoryItem) => void
  onArchiveItem?: (item: InventoryItem) => void
  onRestoreItem?: (item: InventoryItem) => void
}

function expiryFlagClass(level: ExpiryRiskLevel): string {
  switch (level) {
    case 'EXPIRED':
      return 'border-red-600/30 bg-red-600 text-white'
    case 'D30':
      return 'border-red-300 bg-red-100 text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200'
    case 'D60':
      return 'border-orange-300 bg-orange-100 text-orange-900 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-100'
    case 'D90':
      return 'border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100'
    case 'OK':
      return 'border-border bg-surface-muted text-muted'
  }
}

function Flag({
  label,
  className,
}: {
  label: string
  className: string
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide whitespace-nowrap ${className}`}
    >
      {label}
    </span>
  )
}

export function InventoryStockTable({
  items,
  isLoading = false,
  isArchiveBusy = false,
  onEditItem,
  onArchiveItem,
  onRestoreItem,
}: InventoryStockTableProps) {
  if (isLoading) {
    return (
      <div className="cp-card">
        <SkeletonTable rows={6} cols={6} label="Loading inventory" />
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <p className="cp-card border-dashed px-4 py-8 text-center text-sm text-muted">
        No inventory items match this filter.
      </p>
    )
  }

  return (
    <div className="cp-card overflow-x-auto">
      <table className="min-w-full text-left text-sm">
        <thead className="sticky top-0 z-10 border-b border-border bg-surface-muted text-[11px] tracking-wider text-muted uppercase">
          <tr>
            <th className="whitespace-nowrap px-3 py-2.5 font-semibold">
              Medicine
            </th>
            <th className="whitespace-nowrap px-3 py-2.5 font-semibold">
              Strength
            </th>
            <th className="whitespace-nowrap px-3 py-2.5 font-semibold">
              Form
            </th>
            <th className="whitespace-nowrap px-3 py-2.5 font-semibold">
              Batch
            </th>
            <th className="whitespace-nowrap px-3 py-2.5 font-semibold">
              Expiry
            </th>
            <th className="whitespace-nowrap px-3 py-2.5 font-semibold">
              Stock
            </th>
            <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
              Cost
            </th>
            <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
              Selling
            </th>
            <th className="whitespace-nowrap px-3 py-2.5 font-semibold">
              Flags
            </th>
            <th className="px-3 py-2.5 font-semibold"> </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => {
            const expiry = getExpiryRisk(item.expiryDate)
            const low = isLowStock(item)
            const rowTone =
              expiry.level === 'EXPIRED'
                ? 'bg-red-50/70 dark:bg-red-950/20'
                : low
                  ? 'bg-amber-50/50 dark:bg-amber-950/15'
                  : index % 2 === 0
                    ? 'bg-surface'
                    : 'bg-canvas/60'

            return (
              <tr
                key={item.id}
                className={`border-b border-border/80 transition-colors hover:bg-accent-soft/40 ${rowTone}`}
              >
                <td className="max-w-[14rem] px-3 py-2.5">
                  <p className="truncate whitespace-nowrap font-semibold text-ink">
                    {item.brandName}
                    {item.isActive === false ? (
                      <span className="ml-2 text-[10px] font-medium text-muted">
                        Archived
                      </span>
                    ) : null}
                  </p>
                  <p className="truncate whitespace-nowrap text-xs text-muted">
                    {item.genericName}
                  </p>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 font-medium text-ink-secondary">
                  {item.strength}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-ink-secondary">
                  {item.dosageForm}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-medium text-ink">
                  {item.batchNumber}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5">
                  <span className="cp-tabular font-medium text-ink">
                    {item.expiryDate}
                  </span>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-xs text-ink-secondary">
                  {formatPackLooseBreakdown(item)}
                </td>
                <td className="cp-tabular whitespace-nowrap px-3 py-2.5 text-right font-medium text-ink">
                  {formatLkr(item.unitCostPerLoose)}
                </td>
                <td className="cp-tabular whitespace-nowrap px-3 py-2.5 text-right font-semibold text-ink">
                  {formatLkr(item.sellingPricePerLoose)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5">
                  <div className="flex flex-nowrap gap-1">
                    {expiry.level !== 'OK' ? (
                      <Flag
                        label={expiry.label}
                        className={expiryFlagClass(expiry.level)}
                      />
                    ) : null}
                    {low ? (
                      <Flag
                        label="Low stock"
                        className="border-amber-400/60 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100"
                      />
                    ) : null}
                    {expiry.level === 'OK' && !low ? (
                      <Flag
                        label="OK"
                        className="border-border bg-surface-muted text-muted"
                      />
                    ) : null}
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5">
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => onEditItem(item)}
                      className="cp-btn !min-h-8 !px-2.5 !py-1 text-xs"
                      disabled={item.isActive === false}
                    >
                      Edit
                    </button>
                    {item.isActive !== false && onArchiveItem ? (
                      <button
                        type="button"
                        onClick={() => onArchiveItem(item)}
                        className="cp-btn-danger !min-h-8 !px-2.5 !py-1 text-xs"
                        disabled={isArchiveBusy}
                      >
                        Archive
                      </button>
                    ) : null}
                    {item.isActive === false && onRestoreItem ? (
                      <button
                        type="button"
                        onClick={() => onRestoreItem(item)}
                        className="cp-btn-primary !min-h-8 !px-2.5 !py-1 text-xs"
                        disabled={isArchiveBusy}
                      >
                        Restore
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

import type { InventoryItem } from '../../types/clinic'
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
  onEditItem: (item: InventoryItem) => void
}

function expiryBadgeClass(level: ExpiryRiskLevel): string {
  switch (level) {
    case 'EXPIRED':
      return 'border-red-700 bg-red-600 text-white'
    case 'D30':
      return 'border-red-400 bg-red-100 text-red-900'
    case 'D60':
      return 'border-orange-400 bg-orange-100 text-orange-950'
    case 'D90':
      return 'border-amber-400 bg-amber-100 text-amber-950'
    case 'OK':
      return 'border-border bg-canvas text-muted'
  }
}

export function InventoryStockTable({
  items,
  isLoading = false,
  onEditItem,
}: InventoryStockTableProps) {
  if (isLoading) {
    return (
      <p className="rounded-lg border border-border bg-surface px-4 py-8 text-center text-sm text-muted">
        Loading inventory…
      </p>
    )
  }

  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border-strong bg-surface px-4 py-8 text-center text-sm text-muted">
        No inventory items match this filter.
      </p>
    )
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-surface shadow-sm">
      <table className="min-w-full text-left text-sm">
        <thead className="border-b border-border bg-canvas text-sm tracking-wide text-muted uppercase">
          <tr>
            <th className="px-3 py-2 font-semibold">Generic</th>
            <th className="px-3 py-2 font-semibold">Brand</th>
            <th className="px-3 py-2 font-semibold">Strength</th>
            <th className="px-3 py-2 font-semibold">Form</th>
            <th className="px-3 py-2 font-semibold">Batch</th>
            <th className="px-3 py-2 font-semibold">Expiry</th>
            <th className="px-3 py-2 font-semibold">Stock</th>
            <th className="px-3 py-2 font-semibold">Cost</th>
            <th className="px-3 py-2 font-semibold">Selling</th>
            <th className="px-3 py-2 font-semibold">Flags</th>
            <th className="px-3 py-2 font-semibold"> </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((item) => {
            const expiry = getExpiryRisk(item.expiryDate)
            const low = isLowStock(item)
            return (
              <tr
                key={item.id}
                className={
                  expiry.level === 'EXPIRED'
                    ? 'bg-red-50/80'
                    : low
                      ? 'bg-amber-50/40'
                      : 'bg-surface'
                }
              >
                <td className="px-3 py-2 font-medium text-ink">
                  {item.genericName}
                </td>
                <td className="px-3 py-2 text-ink">{item.brandName}</td>
                <td className="px-3 py-2 text-ink-secondary">{item.strength}</td>
                <td className="px-3 py-2 text-ink-secondary">{item.dosageForm}</td>
                <td className="px-3 py-2 font-mono text-xs text-ink-secondary">
                  {item.batchNumber}
                </td>
                <td className="px-3 py-2">
                  <div className="space-y-1">
                    <p className="tabular-nums text-ink">{item.expiryDate}</p>
                    <span
                      className={`inline-flex rounded border px-2 py-1 text-sm font-semibold ${expiryBadgeClass(expiry.level)}`}
                    >
                      {expiry.label}
                    </span>
                  </div>
                </td>
                <td className="px-3 py-2.5 text-sm text-ink-secondary">
                  {formatPackLooseBreakdown(item)}
                </td>
                <td className="px-3 py-2 tabular-nums text-ink">
                  {formatLkr(item.unitCostPerLoose)}
                </td>
                <td className="px-3 py-2 tabular-nums text-ink">
                  {formatLkr(item.sellingPricePerLoose)}
                </td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1">
                    {low ? (
                      <span className="rounded border border-amber-500 bg-amber-100 px-2 py-1 text-sm font-semibold text-amber-950">
                        Low stock
                      </span>
                    ) : null}
                    {expiry.level === 'EXPIRED' ? (
                      <span className="rounded border border-red-700 bg-red-600 px-2 py-1 text-sm font-semibold text-white">
                        Expired batch
                      </span>
                    ) : null}
                  </div>
                </td>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => onEditItem(item)}
                    className="rounded border border-border-strong bg-surface px-2.5 py-1.5 text-sm font-medium text-ink-secondary hover:bg-canvas"
                  >
                    Edit stock
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

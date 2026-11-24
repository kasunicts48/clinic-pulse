import { KpiCard } from '../layout/KpiCard'
import type { InventoryItem } from '../../types/clinic'
import { getExpiryRisk, isLowStock } from '../../utils/inventoryStock'

export interface InventoryAlertSummaryProps {
  items: InventoryItem[]
}

export function InventoryAlertSummary({ items }: InventoryAlertSummaryProps) {
  let expired = 0
  let d30 = 0
  let d60 = 0
  let lowStock = 0

  for (const item of items) {
    const risk = getExpiryRisk(item.expiryDate)
    if (risk.level === 'EXPIRED') expired += 1
    if (risk.level === 'D30') d30 += 1
    if (risk.level === 'D60') d60 += 1
    if (isLowStock(item)) lowStock += 1
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard label="Expired batches" value={expired} tone={expired > 0 ? 'danger' : 'default'} />
      <KpiCard label="Expiring ≤30d" value={d30} tone={d30 > 0 ? 'danger' : 'default'} />
      <KpiCard label="Expiring ≤60d" value={d60} tone={d60 > 0 ? 'warning' : 'default'} />
      <KpiCard label="Low stock" value={lowStock} tone={lowStock > 0 ? 'warning' : 'success'} />
    </div>
  )
}

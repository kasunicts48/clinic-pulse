import type { InventoryItem, InventoryUnit } from '../types/clinic'

export type ExpiryRiskLevel = 'EXPIRED' | 'D30' | 'D60' | 'D90' | 'OK'

function breakDownLooseUnits(
  looseUnits: number,
  looseUnitsPerPack: number,
): { packs: number; remainderLoose: number } {
  if (looseUnitsPerPack <= 0) {
    return { packs: 0, remainderLoose: looseUnits }
  }
  return {
    packs: Math.floor(looseUnits / looseUnitsPerPack),
    remainderLoose: looseUnits % looseUnitsPerPack,
  }
}

export type ExpiryRisk = {
  level: ExpiryRiskLevel
  daysUntilExpiry: number
  label: string
}

export function daysUntilExpiry(expiryDate: string, today = new Date()): number {
  const expiry = new Date(`${expiryDate}T00:00:00`)
  const start = new Date(today)
  start.setHours(0, 0, 0, 0)
  const diffMs = expiry.getTime() - start.getTime()
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24))
}

export function getExpiryRisk(expiryDate: string, today = new Date()): ExpiryRisk {
  const days = daysUntilExpiry(expiryDate, today)
  if (days < 0) {
    return { level: 'EXPIRED', daysUntilExpiry: days, label: 'Expired' }
  }
  if (days <= 30) {
    return { level: 'D30', daysUntilExpiry: days, label: '≤30 days' }
  }
  if (days <= 60) {
    return { level: 'D60', daysUntilExpiry: days, label: '≤60 days' }
  }
  if (days <= 90) {
    return { level: 'D90', daysUntilExpiry: days, label: '≤90 days' }
  }
  return { level: 'OK', daysUntilExpiry: days, label: 'OK' }
}

export function isLowStock(item: InventoryItem): boolean {
  return item.looseStockQuantity <= item.reorderLevelLoose
}

export function formatUnitLabel(unit: InventoryUnit): string {
  switch (unit) {
    case 'BOX':
      return 'boxes'
    case 'STRIP':
      return 'strips'
    case 'BOTTLE':
      return 'bottles'
    case 'TABLET':
      return 'tabs'
    case 'CAPSULE':
      return 'caps'
    case 'ML':
      return 'ml'
    case 'UNIT':
      return 'units'
  }
}

export function formatPackLooseBreakdown(item: InventoryItem): string {
  const { packs, remainderLoose } = breakDownLooseUnits(
    item.looseStockQuantity,
    item.looseUnitsPerPack,
  )
  const packLabel = formatUnitLabel(item.packUnit)
  const looseLabel = formatUnitLabel(item.looseUnit)
  return `${packs} ${packLabel} + ${remainderLoose} ${looseLabel} = ${item.looseStockQuantity} ${looseLabel}`
}

export function formatLkr(amount: number): string {
  return `Rs. ${amount.toLocaleString('en-LK', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}

/** Pack quantity × loose units per pack → total loose units. */
export function convertPacksToLooseUnits(
  packQuantity: number,
  looseUnitsPerPack: number,
): number {
  if (
    !Number.isFinite(packQuantity) ||
    !Number.isFinite(looseUnitsPerPack) ||
    packQuantity < 0 ||
    looseUnitsPerPack < 0
  ) {
    throw new Error('Pack and loose-units-per-pack must be non-negative numbers')
  }
  return packQuantity * looseUnitsPerPack
}

/** Loose units ÷ pack size → whole packs + remainder loose units. */
export function convertLooseUnitsToPacks(
  looseUnits: number,
  looseUnitsPerPack: number,
): { packs: number; remainderLoose: number } {
  if (
    !Number.isFinite(looseUnits) ||
    !Number.isFinite(looseUnitsPerPack) ||
    looseUnits < 0 ||
    looseUnitsPerPack <= 0
  ) {
    throw new Error(
      'Loose units must be non-negative and loose-units-per-pack must be > 0',
    )
  }
  return breakDownLooseUnits(looseUnits, looseUnitsPerPack)
}

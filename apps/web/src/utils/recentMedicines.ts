import type { MedicineSuggestion } from './prescriptionMedicines'
import { medicineKey } from './prescriptionMedicines'

const STORAGE_PREFIX = 'clinic-pulse.recent-medicines.'
const MAX_RECENT = 12

type StoredRecentMedicine = {
  brandName: string
  genericName: string
  strength: string
  dosageForm: string
}

function storageKey(tenantId: string): string {
  return `${STORAGE_PREFIX}${tenantId}`
}

export function loadRecentMedicines(tenantId: string): MedicineSuggestion[] {
  try {
    const raw = window.localStorage.getItem(storageKey(tenantId))
    if (!raw) {
      return []
    }
    const parsed = JSON.parse(raw) as StoredRecentMedicine[]
    if (!Array.isArray(parsed)) {
      return []
    }
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.brandName === 'string' &&
          item.brandName.trim().length > 0,
      )
      .map((item) => ({
        key: medicineKey(item.brandName, item.genericName ?? '', item.strength ?? ''),
        brandName: item.brandName,
        genericName: item.genericName ?? '',
        strength: item.strength ?? '',
        dosageForm: item.dosageForm ?? '',
        source: 'RECENT' as const,
        inStock: false,
      }))
  } catch {
    return []
  }
}

export function rememberRecentMedicine(
  tenantId: string,
  medicine: {
    brandName: string
    genericName?: string
    strength?: string
    dosageForm?: string
  },
): MedicineSuggestion[] {
  const brandName = medicine.brandName.trim()
  if (!brandName) {
    return loadRecentMedicines(tenantId)
  }
  const nextItem: StoredRecentMedicine = {
    brandName,
    genericName: medicine.genericName?.trim() ?? '',
    strength: medicine.strength?.trim() ?? '',
    dosageForm: medicine.dosageForm?.trim() ?? '',
  }
  const existing = loadRecentMedicines(tenantId)
    .map((item) => ({
      brandName: item.brandName,
      genericName: item.genericName,
      strength: item.strength,
      dosageForm: item.dosageForm,
    }))
    .filter(
      (item) =>
        medicineKey(item.brandName, item.genericName, item.strength) !==
        medicineKey(nextItem.brandName, nextItem.genericName, nextItem.strength),
    )
  const next = [nextItem, ...existing].slice(0, MAX_RECENT)
  try {
    window.localStorage.setItem(storageKey(tenantId), JSON.stringify(next))
  } catch {
    // Ignore quota / private-mode failures.
  }
  return loadRecentMedicines(tenantId)
}

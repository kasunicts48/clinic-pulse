import type { InventoryItem, MasterDrugCatalogItem } from '../types/clinic'
import type { SuggestOption } from '../components/ui/SuggestCombobox'

export type StockMedicineSuggestion = {
  id: string
  brandName: string
  genericName: string
  strength: string
  dosageForm: string
  source: 'INVENTORY' | 'CATALOG'
}

/** Unit/type options for the strength dropdown (amount stays free-text). */
export const COMMON_STRENGTH_UNITS: string[] = [
  'mg',
  'mcg',
  'g',
  '%',
  'ml',
  'IU',
  'mg/ml',
  'mg/5 ml',
  'mcg/puff',
  'mg/puff',
]

export const COMMON_STRENGTHS: string[] = [
  '5 mg',
  '10 mg',
  '20 mg',
  '25 mg',
  '40 mg',
  '50 mg',
  '75 mg',
  '80 mg',
  '100 mg',
  '120 mg',
  '200 mg',
  '250 mg',
  '400 mg',
  '500 mg',
  '625 mg',
  '665 mg',
  '1 g',
  '100 mcg/puff',
  '15 mg/5 ml',
  '120 mg/5 ml',
  '250 mg/5 ml',
]

export function parseStrength(strength: string): {
  amount: string
  unit: string
} {
  const trimmed = strength.trim()
  if (!trimmed) {
    return { amount: '', unit: 'mg' }
  }

  const sortedUnits = [...COMMON_STRENGTH_UNITS].sort(
    (a, b) => b.length - a.length,
  )
  for (const unit of sortedUnits) {
    const suffix = ` ${unit}`
    if (trimmed.toLowerCase().endsWith(suffix.toLowerCase())) {
      return {
        amount: trimmed.slice(0, trimmed.length - suffix.length).trim(),
        unit,
      }
    }
    if (trimmed.toLowerCase().endsWith(unit.toLowerCase())) {
      const amount = trimmed.slice(0, trimmed.length - unit.length).trim()
      if (amount) {
        return { amount, unit }
      }
    }
  }

  const match = /^(\d+(?:\.\d+)?)\s*(.*)$/.exec(trimmed)
  if (match) {
    const amount = match[1]
    const rest = match[2].trim()
    if (rest) {
      return { amount, unit: rest }
    }
    return { amount, unit: 'mg' }
  }

  return { amount: trimmed, unit: 'mg' }
}

export function formatStrength(amount: string, unit: string): string {
  const amountTrimmed = amount.trim()
  const unitTrimmed = unit.trim() || 'mg'
  if (!amountTrimmed) {
    return ''
  }
  return `${amountTrimmed} ${unitTrimmed}`
}

export const COMMON_DOSAGE_FORMS: string[] = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Suspension',
  'Injection',
  'Inhaler',
  'Cream',
  'Ointment',
  'Drops',
  'Sachet',
]

export function buildStockMedicineSuggestions(input: {
  inventory?: InventoryItem[]
  catalog?: MasterDrugCatalogItem[]
}): StockMedicineSuggestion[] {
  const byKey = new Map<string, StockMedicineSuggestion>()

  for (const item of input.inventory ?? []) {
    const key = `${item.brandName}|${item.genericName}|${item.strength}`.toLowerCase()
    if (byKey.has(key)) {
      continue
    }
    byKey.set(key, {
      id: `inv-${item.id}`,
      brandName: item.brandName,
      genericName: item.genericName,
      strength: item.strength,
      dosageForm: item.dosageForm,
      source: 'INVENTORY',
    })
  }

  for (const item of input.catalog ?? []) {
    if (!item.isActive) {
      continue
    }
    const key = `${item.brandName}|${item.genericName}|${item.strength}`.toLowerCase()
    if (byKey.has(key)) {
      continue
    }
    byKey.set(key, {
      id: `cat-${item.id}`,
      brandName: item.brandName,
      genericName: item.genericName,
      strength: item.strength,
      dosageForm: item.dosageForm,
      source: 'CATALOG',
    })
  }

  return Array.from(byKey.values()).sort((a, b) =>
    a.brandName.localeCompare(b.brandName),
  )
}

function uniqueSorted(values: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of values) {
    const trimmed = raw.trim()
    if (!trimmed) {
      continue
    }
    const key = trimmed.toLowerCase()
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    result.push(trimmed)
  }
  return result.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
}

export function brandSuggestOptions(
  medicines: StockMedicineSuggestion[],
): SuggestOption[] {
  return medicines.map((med) => ({
    value: med.brandName,
    label: med.brandName,
    meta: [med.genericName, med.strength, med.dosageForm]
      .filter(Boolean)
      .join(' · '),
  }))
}

export function genericSuggestOptions(
  medicines: StockMedicineSuggestion[],
): SuggestOption[] {
  const byGeneric = new Map<string, StockMedicineSuggestion>()
  for (const med of medicines) {
    const key = med.genericName.trim().toLowerCase()
    if (!key || byGeneric.has(key)) {
      continue
    }
    byGeneric.set(key, med)
  }
  return Array.from(byGeneric.values()).map((med) => ({
    value: med.genericName,
    label: med.genericName,
    meta: medicines
      .filter(
        (entry) =>
          entry.genericName.trim().toLowerCase() ===
          med.genericName.trim().toLowerCase(),
      )
      .slice(0, 3)
      .map((entry) => entry.brandName)
      .join(', '),
  }))
}

export function strengthSuggestOptions(
  medicines: StockMedicineSuggestion[],
): SuggestOption[] {
  return uniqueSorted([
    ...COMMON_STRENGTHS,
    ...medicines.map((med) => med.strength),
  ]).map((value) => ({ value, label: value }))
}

export function dosageFormSuggestOptions(
  medicines: StockMedicineSuggestion[],
): SuggestOption[] {
  return uniqueSorted([
    ...COMMON_DOSAGE_FORMS,
    ...medicines.map((med) => med.dosageForm),
  ]).map((value) => ({ value, label: value }))
}

export function findMedicineByBrand(
  medicines: StockMedicineSuggestion[],
  brandName: string,
): StockMedicineSuggestion | undefined {
  const key = brandName.trim().toLowerCase()
  if (!key) {
    return undefined
  }
  return medicines.find((med) => med.brandName.trim().toLowerCase() === key)
}

export function findMedicinesByGeneric(
  medicines: StockMedicineSuggestion[],
  genericName: string,
): StockMedicineSuggestion[] {
  const key = genericName.trim().toLowerCase()
  if (!key) {
    return []
  }
  return medicines.filter(
    (med) => med.genericName.trim().toLowerCase() === key,
  )
}

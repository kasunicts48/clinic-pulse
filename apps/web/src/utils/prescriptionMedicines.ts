import type {
  DispenseSource,
  InventoryItem,
  MasterDrugCatalogItem,
  MealTiming,
  PrescriptionFrequency,
  PrescriptionItem,
} from '../types/clinic'

export type MedicineSuggestionSource = 'STOCK' | 'CATALOG' | 'COMMON' | 'RECENT'

export type MedicineSuggestion = {
  key: string
  brandName: string
  genericName: string
  strength: string
  dosageForm: string
  source: MedicineSuggestionSource
  looseStockQuantity?: number
  inStock: boolean
}

export type MedicinePrefillDefaults = {
  dosage: string
  frequency: PrescriptionFrequency
  durationDays: number
  mealTiming: MealTiming
  dispenseSource: DispenseSource
  quantityToDispense: number
}

const DEFAULTS: MedicinePrefillDefaults = {
  dosage: '1 tab',
  frequency: 'BD',
  durationDays: 3,
  mealTiming: 'AFTER_MEAL',
  dispenseSource: 'IN_HOUSE',
  quantityToDispense: 6,
}

export function medicineKey(
  brandName: string,
  genericName: string,
  strength: string,
): string {
  return `${brandName}|${genericName}|${strength}`.toLowerCase()
}

export function defaultDosageForForm(dosageForm: string): string {
  const form = dosageForm.trim().toLowerCase()
  if (!form) {
    return '1 tab'
  }
  if (
    form.includes('syrup') ||
    form.includes('suspension') ||
    form.includes('solution') ||
    form.includes('elixir') ||
    form === 'ml'
  ) {
    return '5 ml'
  }
  if (form.includes('inhal')) {
    return '2 puffs'
  }
  if (form.includes('drop')) {
    return '2 drops'
  }
  if (form.includes('sachet') || form.includes('powder')) {
    return '1 sachet'
  }
  if (form.includes('cream') || form.includes('ointment') || form.includes('gel')) {
    return 'Apply thin layer'
  }
  if (form.includes('inj') || form.includes('amp')) {
    return '1 dose'
  }
  if (form.includes('cap')) {
    return '1 cap'
  }
  return '1 tab'
}

export function estimateQuantity(
  dosage: string,
  frequency: PrescriptionFrequency,
  durationDays: number,
): number {
  const doseMatch = dosage.match(/(\d+(\.\d+)?)/)
  const doseUnits = doseMatch ? Number(doseMatch[1]) : 1
  const timesPerDay =
    frequency === 'OD' || frequency === 'NOCTE' || frequency === 'SOS'
      ? 1
      : frequency === 'BD'
        ? 2
        : frequency === 'TDS'
          ? 3
          : frequency === 'QID'
            ? 4
            : 1
  return Math.max(
    1,
    Math.ceil(doseUnits * timesPerDay * Math.max(durationDays, 1)),
  )
}

export function defaultsFromSuggestion(
  suggestion: MedicineSuggestion,
): MedicinePrefillDefaults {
  const dosage = defaultDosageForForm(suggestion.dosageForm)
  const frequency = DEFAULTS.frequency
  const durationDays = DEFAULTS.durationDays
  const dispenseSource: DispenseSource =
    suggestion.inStock && (suggestion.looseStockQuantity ?? 0) > 0
      ? 'IN_HOUSE'
      : suggestion.source === 'STOCK'
        ? 'IN_HOUSE'
        : 'OUTSIDE_PHARMACY'
  return {
    dosage,
    frequency,
    durationDays,
    mealTiming: DEFAULTS.mealTiming,
    dispenseSource,
    quantityToDispense: estimateQuantity(dosage, frequency, durationDays),
  }
}

export function createPrescriptionItemFromSuggestion(
  tenantId: string,
  suggestion: MedicineSuggestion,
): PrescriptionItem {
  const defaults = defaultsFromSuggestion(suggestion)
  return {
    id: crypto.randomUUID(),
    tenant_id: tenantId,
    medicineName: suggestion.brandName,
    genericName: suggestion.genericName || undefined,
    strength: suggestion.strength || undefined,
    ...defaults,
  }
}

export function createEmptyPrescriptionItem(
  tenantId: string,
): PrescriptionItem {
  return {
    id: crypto.randomUUID(),
    tenant_id: tenantId,
    medicineName: '',
    ...DEFAULTS,
  }
}

function upsertSuggestion(
  map: Map<string, MedicineSuggestion>,
  next: MedicineSuggestion,
): void {
  const existing = map.get(next.key)
  if (!existing) {
    map.set(next.key, next)
    return
  }
  const preferNext =
    (next.inStock && !existing.inStock) ||
    (next.source === 'STOCK' && existing.source !== 'STOCK') ||
    (next.looseStockQuantity ?? 0) > (existing.looseStockQuantity ?? 0)
  if (preferNext) {
    map.set(next.key, {
      ...existing,
      ...next,
      dosageForm: next.dosageForm || existing.dosageForm,
    })
  } else if (!existing.dosageForm && next.dosageForm) {
    map.set(next.key, { ...existing, dosageForm: next.dosageForm })
  }
}

export function buildMedicineSuggestions(input: {
  inventory?: InventoryItem[]
  catalog?: MasterDrugCatalogItem[]
  common?: Array<{
    brandName: string
    genericName: string
    strength: string
    dosageForm?: string
  }>
  recent?: MedicineSuggestion[]
}): MedicineSuggestion[] {
  const map = new Map<string, MedicineSuggestion>()

  for (const item of input.inventory ?? []) {
    const key = medicineKey(item.brandName, item.genericName, item.strength)
    const existing = map.get(key)
    const stockQty =
      (existing?.looseStockQuantity ?? 0) + item.looseStockQuantity
    upsertSuggestion(map, {
      key,
      brandName: item.brandName,
      genericName: item.genericName,
      strength: item.strength,
      dosageForm: item.dosageForm,
      source: 'STOCK',
      looseStockQuantity: stockQty,
      inStock: stockQty > 0,
    })
  }

  for (const item of input.catalog ?? []) {
    if (!item.isActive) {
      continue
    }
    upsertSuggestion(map, {
      key: medicineKey(item.brandName, item.genericName, item.strength),
      brandName: item.brandName,
      genericName: item.genericName,
      strength: item.strength,
      dosageForm: item.dosageForm,
      source: 'CATALOG',
      inStock: false,
    })
  }

  for (const item of input.common ?? []) {
    upsertSuggestion(map, {
      key: medicineKey(item.brandName, item.genericName, item.strength),
      brandName: item.brandName,
      genericName: item.genericName,
      strength: item.strength,
      dosageForm: item.dosageForm ?? '',
      source: 'COMMON',
      inStock: false,
    })
  }

  for (const item of input.recent ?? []) {
    upsertSuggestion(map, { ...item, source: 'RECENT' })
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.inStock !== b.inStock) {
      return a.inStock ? -1 : 1
    }
    return a.brandName.localeCompare(b.brandName)
  })
}

function scoreSuggestion(med: MedicineSuggestion, query: string): number {
  const q = query.toLowerCase()
  const brand = med.brandName.toLowerCase()
  const generic = med.genericName.toLowerCase()
  const strength = med.strength.toLowerCase()
  const form = med.dosageForm.toLowerCase()
  let score = 0

  if (brand === q || generic === q) score += 100
  else if (brand.startsWith(q)) score += 80
  else if (generic.startsWith(q)) score += 75
  else if (brand.includes(q)) score += 50
  else if (generic.includes(q)) score += 45
  else if (strength.includes(q) || form.includes(q)) score += 20
  else return -1

  if (med.source === 'RECENT') score += 15
  if (med.inStock) score += 10
  if (med.source === 'STOCK') score += 5
  return score
}

export function filterMedicineSuggestions(
  medicines: MedicineSuggestion[],
  query: string,
  limit = 10,
  options?: {
    prescribedItems?: PrescriptionItem[]
    excludeItemId?: string
  },
): MedicineSuggestion[] {
  const prescribedItems = options?.prescribedItems ?? []
  const available = medicines.filter(
    (med) =>
      findDuplicateMedicine(
        prescribedItems,
        {
          medicineName: med.brandName,
          genericName: med.genericName,
          strength: med.strength,
        },
        { excludeId: options?.excludeItemId },
      ) === null,
  )

  const normalized = query.trim().toLowerCase()
  if (!normalized) {
    return [
      ...available.filter((med) => med.source === 'RECENT'),
      ...available.filter((med) => med.inStock),
      ...available,
    ]
      .filter(
        (med, index, all) =>
          all.findIndex((entry) => entry.key === med.key) === index,
      )
      .slice(0, limit)
  }

  return available
    .map((med) => ({ med, score: scoreSuggestion(med, normalized) }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score || a.med.brandName.localeCompare(b.med.brandName))
    .slice(0, limit)
    .map((entry) => entry.med)
}

export function suggestionLabel(med: MedicineSuggestion): string {
  return [med.brandName, med.strength].filter(Boolean).join(' ')
}

export function suggestionMeta(med: MedicineSuggestion): string {
  const parts = [med.genericName, med.dosageForm, med.strength].filter(Boolean)
  if (med.source === 'STOCK') {
    parts.push(
      med.inStock
        ? `Stock ${med.looseStockQuantity ?? 0}`
        : 'Out of stock',
    )
  } else if (med.source === 'CATALOG') {
    parts.push('Catalog')
  } else if (med.source === 'RECENT') {
    parts.push('Recent')
  }
  return parts.join(' · ')
}

export type DuplicateMedicineKind = 'SAME_BRAND' | 'SAME_GENERIC'

export type DuplicateMedicineMatch = {
  kind: DuplicateMedicineKind
  existing: PrescriptionItem
  message: string
}

function normalizeMedicineToken(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Detect same brand, or a different brand of the same generic, already on the Rx. */
export function findDuplicateMedicine(
  items: PrescriptionItem[],
  candidate: {
    medicineName: string
    genericName?: string
    strength?: string
  },
  options?: { excludeId?: string },
): DuplicateMedicineMatch | null {
  const brand = normalizeMedicineToken(candidate.medicineName)
  const generic = normalizeMedicineToken(candidate.genericName)
  if (!brand && !generic) {
    return null
  }

  for (const existing of items) {
    if (options?.excludeId && existing.id === options.excludeId) {
      continue
    }
    const existingBrand = normalizeMedicineToken(existing.medicineName)
    if (!existingBrand) {
      continue
    }

    if (brand && existingBrand === brand) {
      const strengthNote = candidate.strength?.trim()
        ? ` (${candidate.strength.trim()})`
        : ''
      return {
        kind: 'SAME_BRAND',
        existing,
        message: `${existing.medicineName}${strengthNote} is already on this prescription.`,
      }
    }

    const existingGeneric = normalizeMedicineToken(existing.genericName)
    if (generic && existingGeneric && generic === existingGeneric) {
      return {
        kind: 'SAME_GENERIC',
        existing,
        message: `${candidate.medicineName || candidate.genericName} uses the same generic (${existing.genericName}) as ${existing.medicineName} already on this prescription.`,
      }
    }
  }

  return null
}

export function isMedicineAlreadyPrescribed(
  items: PrescriptionItem[],
  candidate: {
    medicineName: string
    genericName?: string
    strength?: string
  },
  options?: { excludeId?: string },
): boolean {
  return findDuplicateMedicine(items, candidate, options) !== null
}

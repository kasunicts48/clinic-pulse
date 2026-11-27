import type { PrescriptionItem, PrescriptionTemplate } from '../types/clinic'
import { findDuplicateMedicine } from './prescriptionMedicines'

export type MergeTemplateResult = {
  items: PrescriptionItem[]
  addedCount: number
  skippedCount: number
  skippedNames: string[]
}

/** Strip ids for template persistence payloads. */
export function toTemplateItemPayload(
  items: PrescriptionItem[],
): Omit<PrescriptionItem, 'id' | 'tenant_id'>[] {
  return items.map(
    ({
      medicineName,
      genericName,
      strength,
      dosage,
      frequency,
      customFrequency,
      durationDays,
      mealTiming,
      dispenseSource,
      quantityToDispense,
      instructions,
    }) => ({
      medicineName,
      genericName,
      strength,
      dosage,
      frequency,
      customFrequency,
      durationDays,
      mealTiming,
      dispenseSource,
      quantityToDispense,
      instructions,
    }),
  )
}

/**
 * Merge applied template lines into the current chart, skipping duplicates
 * (same brand/generic/strength). Distinct from single-medicine quick-add chips.
 */
export function mergeTemplateItemsIntoPrescription(
  current: PrescriptionItem[],
  templateItems: PrescriptionItem[],
  tenantId: string,
): MergeTemplateResult {
  const next = [...current]
  const skippedNames: string[] = []
  let addedCount = 0

  for (const item of templateItems) {
    const duplicate = findDuplicateMedicine(next, {
      medicineName: item.medicineName,
      genericName: item.genericName,
      strength: item.strength,
    })
    if (duplicate) {
      skippedNames.push(item.medicineName)
      continue
    }
    next.push({
      ...item,
      id: crypto.randomUUID(),
      tenant_id: tenantId,
    })
    addedCount += 1
  }

  return {
    items: next,
    addedCount,
    skippedCount: skippedNames.length,
    skippedNames,
  }
}

export function describeTemplateSummary(template: PrescriptionTemplate): string {
  const count = template.items.length
  const meds = count === 1 ? '1 medicine' : `${count} medicines`
  const names = template.items
    .map((item) => item.medicineName.trim())
    .filter(Boolean)
    .slice(0, 2)
  if (names.length === 0) {
    return meds
  }
  const more = count > names.length ? ` +${count - names.length}` : ''
  return `${meds} · ${names.join(' + ')}${more}`
}

/** Short chips to help name a quick prescription pack. */
export const QUICK_PRESCRIPTION_NAME_CHIPS: readonly string[] = [
  'URTI pack',
  'Viral fever pack',
  'Gastritis pack',
  'UTI pack',
  'Hypertension follow-up',
  'Diabetes follow-up',
  'Allergy pack',
  'Pain pack',
]

export function summarizeMedicineLines(medicineNames: string[]): string {
  const names = medicineNames.map((name) => name.trim()).filter(Boolean)
  if (names.length === 0) {
    return ''
  }
  if (names.length <= 3) {
    return names.join(', ')
  }
  return `${names.slice(0, 3).join(', ')} +${names.length - 3} more`
}

/** Prefer chart diagnosis; else the same medicine summary as “Will save”. */
export function suggestTemplateName(input: {
  diagnosis?: string
  medicineNames?: string[]
}): string {
  const diagnosis = input.diagnosis?.trim() ?? ''
  if (diagnosis) {
    return diagnosis.length > 48 ? `${diagnosis.slice(0, 45).trim()}…` : diagnosis
  }
  return summarizeMedicineLines(input.medicineNames ?? [])
}

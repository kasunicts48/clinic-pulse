/**
 * Curated allergy / chronic-condition suggestions for patient intake.
 * Labels align with tokens used by clinicalSafety matching where possible.
 */

export const ALLERGY_SUGGESTIONS: readonly string[] = [
  'Penicillin',
  'Amoxicillin',
  'Beta-lactam',
  'Sulfa',
  'Sulfonamide',
  'Co-trimoxazole',
  'NSAID',
  'Ibuprofen',
  'Diclofenac',
  'Naproxen',
  'Aspirin',
  'Paracetamol',
  'Codeine',
  'Morphine',
  'Tramadol',
  'Latex',
  'Iodine',
  'Contrast media',
  'Eggs',
  'Peanuts',
  'Seafood',
  'Milk protein',
] as const

export const CHRONIC_CONDITION_SUGGESTIONS: readonly string[] = [
  'Hypertension',
  'Diabetes',
  'Type 2 diabetes',
  'Asthma',
  'COPD',
  'Ischemic heart disease',
  'CAD',
  'Heart failure',
  'Chronic kidney disease',
  'CKD',
  'Liver disease',
  'Hepatitis',
  'Cirrhosis',
  'Dyslipidemia',
  'Hypothyroidism',
  'Hyperthyroidism',
  'Gastritis',
  'Peptic ulcer',
  'Epilepsy',
  'Stroke',
  'Anemia',
  'Arthritis',
  'Pregnancy',
  'Breastfeeding',
] as const

export function parseClinicalTagList(raw: string): string[] {
  return raw
    .split(',')
    .map((part) => part.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
}

/** Case-insensitive dedupe; keeps first-seen casing. */
export function uniqueClinicalTags(tags: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const tag of tags) {
    const normalized = tag.trim().replace(/\s+/g, ' ')
    if (!normalized) {
      continue
    }
    const key = normalized.toLowerCase()
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    result.push(normalized)
  }
  return result
}

/** Prefer curated suggestion casing when the value matches ignore-case. */
export function canonicalizeClinicalTag(
  raw: string,
  suggestions: readonly string[],
): string {
  const normalized = raw.trim().replace(/\s+/g, ' ')
  if (!normalized) {
    return ''
  }
  const hit = suggestions.find(
    (suggestion) => suggestion.toLowerCase() === normalized.toLowerCase(),
  )
  return hit ?? normalized
}

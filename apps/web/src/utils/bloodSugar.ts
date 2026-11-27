export type BloodSugarUnit = 'mg/dL' | 'mmol/L'

export const BLOOD_SUGAR_UNITS: BloodSugarUnit[] = ['mg/dL', 'mmol/L']

export const DEFAULT_BLOOD_SUGAR_UNIT: BloodSugarUnit = 'mg/dL'

export type ParsedBloodSugar = {
  value: string
  unit: BloodSugarUnit
}

export function parseBloodSugar(raw: string): ParsedBloodSugar {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { value: '', unit: DEFAULT_BLOOD_SUGAR_UNIT }
  }

  const match = trimmed.match(
    /^([0-9]+(?:\.[0-9]+)?)\s*(mg\/dL|mmol\/L)?$/i,
  )
  if (!match) {
    return { value: trimmed, unit: DEFAULT_BLOOD_SUGAR_UNIT }
  }

  const unitRaw = match[2]?.toLowerCase()
  const unit: BloodSugarUnit =
    unitRaw === 'mmol/l' ? 'mmol/L' : DEFAULT_BLOOD_SUGAR_UNIT

  return { value: match[1], unit }
}

export function formatBloodSugar(
  value: string,
  unit: BloodSugarUnit,
): string {
  const trimmed = value.trim()
  if (!trimmed) {
    return ''
  }
  return `${trimmed} ${unit}`
}

export function validateBloodSugarValue(
  value: string,
  unit: BloodSugarUnit,
): string | null {
  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }
  const numeric = Number(trimmed)
  if (!Number.isFinite(numeric)) {
    return 'Enter a numeric blood sugar value.'
  }
  if (unit === 'mg/dL') {
    if (numeric < 20 || numeric > 600) {
      return 'mg/dL should be between 20 and 600.'
    }
    return null
  }
  if (numeric < 1 || numeric > 33) {
    return 'mmol/L should be between 1 and 33.'
  }
  return null
}

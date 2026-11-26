/** Format primary + additional diagnoses for display, print, and summaries. */
export function formatDiagnoses(
  primary: string,
  additional: string[] = [],
): string {
  const primaryTrimmed = primary.trim()
  const extras = additional
    .map((item) => item.trim())
    .filter(Boolean)
    .filter(
      (item) => item.toLowerCase() !== primaryTrimmed.toLowerCase(),
    )

  if (!primaryTrimmed && extras.length === 0) {
    return ''
  }
  if (extras.length === 0) {
    return primaryTrimmed
  }
  if (!primaryTrimmed) {
    return extras.join('; ')
  }
  return [primaryTrimmed, ...extras].join('; ')
}

export function normalizeAdditionalDiagnoses(
  values: string[],
  primary: string,
): string[] {
  const primaryKey = primary.trim().toLowerCase()
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of values) {
    const trimmed = raw.trim()
    if (!trimmed) {
      continue
    }
    const key = trimmed.toLowerCase()
    if (key === primaryKey || seen.has(key)) {
      continue
    }
    seen.add(key)
    result.push(trimmed)
  }
  return result
}

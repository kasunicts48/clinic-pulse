/** Local calendar date as YYYY-MM-DD. */
export function toLocalDateOnly(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Tomorrow in the browser's local calendar (today + 1). */
export function tomorrowLocalDateOnly(): string {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() + 1)
  return toLocalDateOnly(date)
}

export function isFollowUpDateValid(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) {
    return true
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return false
  }
  return trimmed >= tomorrowLocalDateOnly()
}

export const FOLLOW_UP_DATE_ERROR =
  'Follow-up date must be tomorrow or a later date.'

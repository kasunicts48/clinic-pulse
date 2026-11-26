/** Calendar date as YYYY-MM-DD in the server's local timezone. */
export function toLocalDateOnly(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Tomorrow (today + 1) as YYYY-MM-DD. */
export function tomorrowLocalDateOnly(): string {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + 1);
  return toLocalDateOnly(date);
}

export const FOLLOW_UP_DATE_MUST_BE_FUTURE =
  'Follow-up date must be tomorrow or a later date.';

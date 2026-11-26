const NETWORK_MESSAGE =
  "Can't reach the ClinicPulse server. Check that the API is running and your connection is online, then try again."

const DEFAULT_FALLBACK = 'Something went wrong. Please try again.'

const AUTH_CONFIG_PATTERNS = [
  /tenant_id is missing/i,
  /auth token is missing/i,
  /VITE_TENANT_ID/i,
  /VITE_AUTH_TOKEN/i,
  /configureApiClinicService/i,
]

export function isNetworkError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const name = error.name
  const message = error.message.toLowerCase()
  if (name === 'TypeError' && /failed to fetch|networkerror|load failed|network request failed/i.test(error.message)) {
    return true
  }
  if (name === 'NetworkError') return true
  if (/failed to fetch|networkerror|network request failed|load failed|err_connection|econnrefused|enotfound/i.test(message)) {
    return true
  }
  return false
}

function stripTechnicalPrefix(detail: string): string {
  return detail
    .replace(/^API\s+\d+\s*:\s*/i, '')
    .replace(/^(Forbidden|Unauthorized|Bad Request|Conflict|Not Found)\s*:\s*/i, '')
    .trim()
}

function isAuthConfigError(message: string): boolean {
  return AUTH_CONFIG_PATTERNS.some((pattern) => pattern.test(message))
}

function getStatus(error: unknown): number | undefined {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (typeof status === 'number') return status
  }
  return undefined
}

function getRawMessage(error: unknown): string {
  if (error instanceof Error) return error.message.trim()
  if (typeof error === 'string') return error.trim()
  return ''
}

const CREDENTIALS_MESSAGE = 'Email or password is incorrect.'
const SESSION_EXPIRED_MESSAGE = 'Your session expired. Please sign in again.'

export type UserFacingErrorContext = 'credentials' | 'session'

export type UserFacingErrorOptions = {
  /**
   * `credentials` — pre-session login/register failures (bad email/password).
   * `session` (default) — mid-session expired/invalid token failures.
   */
  context?: UserFacingErrorContext
}

/**
 * Map any thrown value to a calm, actionable message for clinic staff.
 */
export function toUserFacingMessage(
  error: unknown,
  fallback: string = DEFAULT_FALLBACK,
  options?: UserFacingErrorOptions,
): string {
  const context = options?.context ?? 'session'

  if (error instanceof DOMException && error.name === 'AbortError') {
    return 'Request was cancelled.'
  }
  if (error instanceof Error && error.name === 'AbortError') {
    return 'Request was cancelled.'
  }

  if (isNetworkError(error)) {
    return NETWORK_MESSAGE
  }

  const status = getStatus(error)
  const raw = getRawMessage(error)
  const detail = stripTechnicalPrefix(raw)

  if (status === 0 || raw.toLowerCase() === 'failed to fetch') {
    return NETWORK_MESSAGE
  }

  if (isAuthConfigError(raw)) {
    return "You're not signed in to a clinic workspace. Sign in again."
  }

  if (status === 401) {
    return context === 'credentials'
      ? CREDENTIALS_MESSAGE
      : SESSION_EXPIRED_MESSAGE
  }
  if (status === 403) {
    return "You don't have permission to do that."
  }
  if (status === 404) {
    return "We couldn't find that record. It may have been removed."
  }
  if (status === 409) {
    return detail || 'This conflicts with an existing record.'
  }
  if (status === 400 || status === 422) {
    return detail || fallback
  }
  if (status === 429) {
    return 'Too many requests. Wait a moment and try again.'
  }
  if (typeof status === 'number' && status >= 500) {
    return 'The server had a problem. Please try again in a moment.'
  }

  // Plain Error strings that still look like network failures
  if (/failed to fetch/i.test(raw)) {
    return NETWORK_MESSAGE
  }

  // Prefer cleaned server detail when it doesn't look technical
  if (detail && !/^API\s+\d+/i.test(detail) && detail.length < 240) {
    // Still rewrite bare Forbidden/Unauthorized leftovers
    if (/^forbidden$/i.test(detail)) {
      return "You don't have permission to do that."
    }
    if (/^unauthorized$/i.test(detail)) {
      return context === 'credentials'
        ? CREDENTIALS_MESSAGE
        : SESSION_EXPIRED_MESSAGE
    }
    return detail
  }

  return fallback || DEFAULT_FALLBACK
}

export function isApiForbidden(error: unknown): boolean {
  return getStatus(error) === 403
}

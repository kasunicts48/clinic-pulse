import type {
  AuthSession,
  LoginInput,
  RegisterClinicInput,
  RegisterClinicResult,
} from '../types/auth'
import {
  ApiError,
  configureApiClinicService,
  getApiClinicConfig,
  registerSessionRefreshHandler,
} from './apiClinicService'

const SESSION_STORAGE_KEY = 'clinicpulse.auth.session'

export const SESSION_UPDATED_EVENT = 'clinicpulse:session-updated'
export const SESSION_EXPIRED_NOTICE_KEY = 'clinicpulse.auth.sessionExpiredNotice'

const API_BASE =
  import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/$/, '') ||
  'http://localhost:3001'

type TokenRefreshResponse = Pick<
  AuthSession,
  | 'accessToken'
  | 'refreshToken'
  | 'tokenType'
  | 'expiresIn'
  | 'accessTokenExpiresAt'
  | 'refreshTokenExpiresAt'
  | 'user'
>

async function authRequest<T>(path: string, body: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw error
    }
    throw new ApiError(0, 'Failed to fetch')
  }

  if (!response.ok) {
    let detail = response.statusText
    try {
      const payload = (await response.json()) as {
        message?: string | string[]
      }
      if (Array.isArray(payload.message)) {
        detail = payload.message.join(', ')
      } else if (typeof payload.message === 'string') {
        detail = payload.message
      }
    } catch {
      // keep statusText
    }
    throw new ApiError(
      response.status,
      detail || `Request failed (${response.status})`,
    )
  }

  return (await response.json()) as T
}

function isUsableSession(session: AuthSession | null): session is AuthSession {
  return Boolean(
    session?.accessToken &&
      session.refreshToken &&
      session.user?.email &&
      session.user?.id,
  )
}

export function applySessionToApiClient(session: AuthSession | null): void {
  if (!session) {
    configureApiClinicService({
      accessToken: '',
      tenantId: '',
    })
    return
  }

  configureApiClinicService({
    accessToken: session.accessToken,
    tenantId: session.user.tenantId ?? session.tenant?.id ?? '',
  })
}

export function loadStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuthSession
    // Legacy sessions without refreshToken must re-authenticate.
    if (!isUsableSession(parsed)) {
      clearSession()
      return null
    }
    applySessionToApiClient(parsed)
    return parsed
  } catch {
    clearSession()
    return null
  }
}

export function persistSession(session: AuthSession): void {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  applySessionToApiClient(session)
  window.dispatchEvent(
    new CustomEvent(SESSION_UPDATED_EVENT, { detail: session }),
  )
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_STORAGE_KEY)
  applySessionToApiClient(null)
}

export function setSessionExpiredNotice(message: string): void {
  sessionStorage.setItem(SESSION_EXPIRED_NOTICE_KEY, message)
}

export function consumeSessionExpiredNotice(): string | null {
  const message = sessionStorage.getItem(SESSION_EXPIRED_NOTICE_KEY)
  if (message) {
    sessionStorage.removeItem(SESSION_EXPIRED_NOTICE_KEY)
  }
  return message
}

export async function login(input: LoginInput): Promise<AuthSession> {
  const result = await authRequest<AuthSession>('/auth/login', {
    email: input.email.trim().toLowerCase(),
    password: input.password,
  })
  if (!isUsableSession(result)) {
    throw new ApiError(500, 'Login response was missing session tokens')
  }
  persistSession(result)
  return result
}

export async function registerClinic(
  input: RegisterClinicInput,
): Promise<RegisterClinicResult> {
  const result = await authRequest<RegisterClinicResult>('/auth/register', {
    clinicName: input.clinicName.trim(),
    address: input.address.trim(),
    phone: input.phone.trim(),
    slmcNumber: input.slmcNumber.trim(),
    defaultConsultationFee: input.defaultConsultationFee,
    doctorFullName: input.doctorFullName.trim(),
    email: input.email.trim().toLowerCase(),
    password: input.password,
    doctorSlmcNumber: input.doctorSlmcNumber?.trim() || undefined,
  })
  if (!isUsableSession(result)) {
    throw new ApiError(500, 'Register response was missing session tokens')
  }
  persistSession(result)
  return result
}

export async function refreshStoredSession(): Promise<AuthSession> {
  const current = loadStoredSession()
  if (!current?.refreshToken) {
    throw new ApiError(401, 'Your session expired. Please sign in again.')
  }

  const refreshed = await authRequest<TokenRefreshResponse>('/auth/refresh', {
    refreshToken: current.refreshToken,
  })

  const next: AuthSession = {
    ...current,
    accessToken: refreshed.accessToken,
    refreshToken: refreshed.refreshToken,
    tokenType: refreshed.tokenType,
    expiresIn: refreshed.expiresIn,
    accessTokenExpiresAt: refreshed.accessTokenExpiresAt,
    refreshTokenExpiresAt: refreshed.refreshTokenExpiresAt,
    user: refreshed.user ?? current.user,
  }

  if (!isUsableSession(next)) {
    throw new ApiError(401, 'Your session expired. Please sign in again.')
  }

  persistSession(next)
  return next
}

export async function logoutRemote(): Promise<void> {
  const current = loadStoredSession()
  const refreshToken = current?.refreshToken
  clearSession()
  if (!refreshToken) return
  try {
    await authRequest<{ message: string }>('/auth/logout', { refreshToken })
  } catch {
    // Local sign-out already completed; ignore network/revoke failures.
  }
}

/** Active clinic tenant for API calls (session → runtime config → optional env). */
export function getActiveTenantId(): string {
  const fromConfig = getApiClinicConfig().tenantId?.trim()
  if (fromConfig) return fromConfig
  const fromEnv = import.meta.env.VITE_TENANT_ID?.trim()
  if (fromEnv) return fromEnv
  return ''
}

registerSessionRefreshHandler(async () => {
  try {
    await refreshStoredSession()
    return true
  } catch {
    return false
  }
})

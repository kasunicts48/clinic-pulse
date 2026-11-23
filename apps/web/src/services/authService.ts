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
} from './apiClinicService'

const SESSION_STORAGE_KEY = 'clinicpulse.auth.session'

const API_BASE =
  import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/$/, '') ||
  'http://localhost:3001'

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
    if (!parsed?.accessToken || !parsed?.user?.email) return null
    applySessionToApiClient(parsed)
    return parsed
  } catch {
    return null
  }
}

export function persistSession(session: AuthSession): void {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  applySessionToApiClient(session)
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_STORAGE_KEY)
  applySessionToApiClient(null)
}

export async function login(input: LoginInput): Promise<AuthSession> {
  const result = await authRequest<AuthSession>('/auth/login', {
    email: input.email.trim().toLowerCase(),
    password: input.password,
  })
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
  persistSession(result)
  return result
}

/** Active clinic tenant for API calls (session → runtime config → optional env). */
export function getActiveTenantId(): string {
  const fromConfig = getApiClinicConfig().tenantId?.trim()
  if (fromConfig) return fromConfig
  const fromEnv = import.meta.env.VITE_TENANT_ID?.trim()
  if (fromEnv) return fromEnv
  return ''
}

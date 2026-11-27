import type { UserRole } from './clinic'

export interface AuthUser {
  id: string
  email: string
  fullName: string
  role: UserRole
  tenantId: string | null
  slmcNumber?: string | null
  /** When true, this assistant cannot see clinic revenue totals. */
  restrictRevenue?: boolean
}

export interface AuthTenantSummary {
  id: string
  name: string
  slug: string
}

export interface AuthSession {
  accessToken: string
  refreshToken: string
  tokenType: 'Bearer'
  expiresIn: string
  accessTokenExpiresAt?: string
  refreshTokenExpiresAt?: string
  user: AuthUser
  tenant?: AuthTenantSummary
}

export interface LoginInput {
  email: string
  password: string
}

export interface RegisterClinicInput {
  clinicName: string
  address: string
  phone: string
  slmcNumber: string
  defaultConsultationFee?: number
  doctorFullName: string
  email: string
  password: string
  doctorSlmcNumber?: string
}

export interface RegisterClinicResult extends AuthSession {
  subscription?: {
    id: string
    status: string
    trialEndsAt?: string | null
    currentPeriodEnd?: string
  }
}

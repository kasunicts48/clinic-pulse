import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { UserRole } from '../types/clinic'
import { useAuth } from './useAuth'

/** Clinic UI roles that can be previewed in the shell (never elevates JWT). */
export type RolePreview = Extract<
  UserRole,
  'CLINIC_DOCTOR' | 'CLINIC_ASSISTANT'
>

const STORAGE_KEY = 'clinicpulse.ui.rolePreview'

type RolePreviewContextValue = {
  /** Authenticated JWT role — source of truth for API authorization. */
  sessionRole: UserRole | null
  /** Tab-local UI preview; null means no override. */
  previewRole: RolePreview | null
  /**
   * UI visibility role: `previewRole ?? sessionRole`.
   * Never grant Doctor privileges when the real session is CLINIC_ASSISTANT.
   */
  effectiveRole: UserRole | null
  /** True only for real CLINIC_DOCTOR / SUPER_ADMIN accounts. */
  canPreviewRoles: boolean
  /** True when a preview differs from the session role for clinic UX. */
  isPreviewing: boolean
  setPreviewRole: (role: RolePreview) => void
  clearPreview: () => void
}

const RolePreviewContext = createContext<RolePreviewContextValue | null>(null)

function canUseRolePreview(role: UserRole | null | undefined): boolean {
  return role === 'CLINIC_DOCTOR' || role === 'SUPER_ADMIN'
}

function parseStoredPreview(raw: string | null): RolePreview | null {
  if (raw === 'CLINIC_DOCTOR' || raw === 'CLINIC_ASSISTANT') return raw
  return null
}

function readStoredPreview(): RolePreview | null {
  try {
    return parseStoredPreview(sessionStorage.getItem(STORAGE_KEY))
  } catch {
    return null
  }
}

function writeStoredPreview(role: RolePreview | null): void {
  try {
    if (role === null) {
      sessionStorage.removeItem(STORAGE_KEY)
    } else {
      sessionStorage.setItem(STORAGE_KEY, role)
    }
  } catch {
    // sessionStorage may be unavailable; preview still works in-memory.
  }
}

export function RolePreviewProvider({ children }: { children: ReactNode }) {
  const { session, isAuthenticated } = useAuth()
  const sessionRole = session?.user.role ?? null
  const canPreviewRoles = canUseRolePreview(sessionRole)

  const [previewRole, setPreviewRoleState] = useState<RolePreview | null>(() =>
    canUseRolePreview(session?.user.role) ? readStoredPreview() : null,
  )

  useEffect(() => {
    if (!isAuthenticated || !canPreviewRoles) {
      setPreviewRoleState(null)
      writeStoredPreview(null)
      return
    }
    setPreviewRoleState(readStoredPreview())
  }, [isAuthenticated, canPreviewRoles, sessionRole])

  const setPreviewRole = useCallback(
    (role: RolePreview) => {
      if (!canPreviewRoles) return
      setPreviewRoleState(role)
      writeStoredPreview(role)
    },
    [canPreviewRoles],
  )

  const clearPreview = useCallback(() => {
    setPreviewRoleState(null)
    writeStoredPreview(null)
  }, [])

  const effectiveRole = useMemo<UserRole | null>(() => {
    if (!sessionRole) return null
    // Assistants cannot elevate via stored or in-memory preview.
    if (sessionRole === 'CLINIC_ASSISTANT') return 'CLINIC_ASSISTANT'
    if (!canPreviewRoles) return sessionRole
    return previewRole ?? sessionRole
  }, [sessionRole, previewRole, canPreviewRoles])

  const isPreviewing = useMemo(() => {
    if (!canPreviewRoles || !previewRole || !sessionRole) return false
    return previewRole !== sessionRole
  }, [canPreviewRoles, previewRole, sessionRole])

  const value = useMemo<RolePreviewContextValue>(
    () => ({
      sessionRole,
      previewRole: canPreviewRoles ? previewRole : null,
      effectiveRole,
      canPreviewRoles,
      isPreviewing,
      setPreviewRole,
      clearPreview,
    }),
    [
      sessionRole,
      previewRole,
      effectiveRole,
      canPreviewRoles,
      isPreviewing,
      setPreviewRole,
      clearPreview,
    ],
  )

  return (
    <RolePreviewContext.Provider value={value}>
      {children}
    </RolePreviewContext.Provider>
  )
}

export function useRolePreview(): RolePreviewContextValue {
  const ctx = useContext(RolePreviewContext)
  if (!ctx) {
    throw new Error('useRolePreview must be used within RolePreviewProvider')
  }
  return ctx
}

/** Clinic UX checks: assistant view vs doctor-level (doctor or super-admin). */
export function isAssistantEffectiveRole(
  role: UserRole | null | undefined,
): boolean {
  return role === 'CLINIC_ASSISTANT'
}

export function isDoctorLevelEffectiveRole(
  role: UserRole | null | undefined,
): boolean {
  return role === 'CLINIC_DOCTOR' || role === 'SUPER_ADMIN'
}

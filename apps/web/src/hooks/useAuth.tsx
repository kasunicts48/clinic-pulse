import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type {
  AuthSession,
  LoginInput,
  RegisterClinicInput,
} from '../types/auth'
import * as authService from '../services/authService'
import {
  UNAUTHORIZED_EVENT,
  type UnauthorizedEventDetail,
} from '../services/apiClinicService'

type AuthContextValue = {
  session: AuthSession | null
  isAuthenticated: boolean
  login: (input: LoginInput) => Promise<AuthSession>
  register: (input: RegisterClinicInput) => Promise<AuthSession>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

const REFRESH_SKEW_MS = 60_000

function msUntilAccessRefresh(session: AuthSession | null): number | null {
  if (!session?.accessTokenExpiresAt) return null
  const expiresAt = Date.parse(session.accessTokenExpiresAt)
  if (!Number.isFinite(expiresAt)) return null
  return Math.max(5_000, expiresAt - Date.now() - REFRESH_SKEW_MS)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() =>
    authService.loadStoredSession(),
  )
  const refreshTimerRef = useRef<number | null>(null)

  const clearRefreshTimer = useCallback(() => {
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current)
      refreshTimerRef.current = null
    }
  }, [])

  const scheduleProactiveRefresh = useCallback(
    (next: AuthSession | null) => {
      clearRefreshTimer()
      const delay = msUntilAccessRefresh(next)
      if (delay === null) return
      refreshTimerRef.current = window.setTimeout(() => {
        void authService.refreshStoredSession().catch(() => {
          authService.setSessionExpiredNotice(
            'Your session expired. Please sign in again.',
          )
          authService.clearSession()
          setSession(null)
        })
      }, delay)
    },
    [clearRefreshTimer],
  )

  const login = useCallback(async (input: LoginInput) => {
    const next = await authService.login(input)
    setSession(next)
    return next
  }, [])

  const register = useCallback(async (input: RegisterClinicInput) => {
    const next = await authService.registerClinic(input)
    setSession(next)
    return next
  }, [])

  const logout = useCallback(() => {
    clearRefreshTimer()
    void authService.logoutRemote()
    setSession(null)
  }, [clearRefreshTimer])

  useEffect(() => {
    scheduleProactiveRefresh(session)
    return clearRefreshTimer
  }, [session, scheduleProactiveRefresh, clearRefreshTimer])

  useEffect(() => {
    const onUnauthorized = (event: Event) => {
      const detail = (event as CustomEvent<UnauthorizedEventDetail>).detail
      authService.setSessionExpiredNotice(
        detail?.message ?? 'Your session expired. Please sign in again.',
      )
      clearRefreshTimer()
      authService.clearSession()
      setSession(null)
    }

    const onSessionUpdated = (event: Event) => {
      const next = (event as CustomEvent<AuthSession>).detail
      if (next?.accessToken) {
        setSession(next)
      }
    }

    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    window.addEventListener(
      authService.SESSION_UPDATED_EVENT,
      onSessionUpdated,
    )
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
      window.removeEventListener(
        authService.SESSION_UPDATED_EVENT,
        onSessionUpdated,
      )
    }
  }, [clearRefreshTimer])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      isAuthenticated: Boolean(session?.accessToken && session.refreshToken),
      login,
      register,
      logout,
    }),
    [session, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}

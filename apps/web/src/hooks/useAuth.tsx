import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type {
  AuthSession,
  LoginInput,
  RegisterClinicInput,
} from '../types/auth'
import * as authService from '../services/authService'
import { UNAUTHORIZED_EVENT } from '../services/apiClinicService'

type AuthContextValue = {
  session: AuthSession | null
  isAuthenticated: boolean
  login: (input: LoginInput) => Promise<AuthSession>
  register: (input: RegisterClinicInput) => Promise<AuthSession>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() =>
    authService.loadStoredSession(),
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
    authService.clearSession()
    setSession(null)
  }, [])

  useEffect(() => {
    const onUnauthorized = () => {
      authService.clearSession()
      setSession(null)
    }
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      isAuthenticated: Boolean(session?.accessToken),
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

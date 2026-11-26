import { useEffect, useState, type FormEvent } from 'react'
import { BrandMark } from '../components/layout/BrandMark'
import { useAuth } from '../hooks/useAuth'
import { consumeSessionExpiredNotice } from '../services/authService'
import { toUserFacingMessage } from '../utils/userFacingError'

export interface LoginPageProps {
  onGoRegister: () => void
}

export function LoginPage({ onGoRegister }: LoginPageProps) {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    const notice = consumeSessionExpiredNotice()
    if (notice) {
      setError(notice)
    }
  }, [])

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setPending(true)
    try {
      await login({ email, password })
    } catch (err) {
      setError(
        toUserFacingMessage(err, "Couldn't sign you in. Please try again.", {
          context: 'credentials',
        }),
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-canvas px-4 py-10">
      <div className="cp-card w-full max-w-md p-7 sm:p-9">
        <BrandMark variant="logo" className="h-14 w-full max-w-[15rem]" />
        <h1 className="cp-page-title mt-6">Sign in</h1>
        <p className="mt-2 text-base leading-relaxed text-muted">
          Clinic doctor or platform admin access to your live workspace.
        </p>

        <form className="mt-7 space-y-4" onSubmit={(e) => void onSubmit(e)}>
          <label className="cp-label">
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="cp-input mt-1"
            />
          </label>
          <label className="cp-label">
            Password
            <input
              type="password"
              required
              minLength={8}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="cp-input mt-1"
            />
          </label>

          {error ? (
            <p className="rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={pending}
            className="cp-btn-primary w-full"
          >
            {pending ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-muted">
          New clinic?{' '}
          <button
            type="button"
            onClick={onGoRegister}
            className="cursor-pointer font-medium text-accent underline transition hover:opacity-80"
          >
            Register
          </button>
        </p>
      </div>
    </div>
  )
}

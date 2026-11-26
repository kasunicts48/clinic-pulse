import { useState, type FormEvent } from 'react'
import { BrandMark } from '../components/layout/BrandMark'
import { useAuth } from '../hooks/useAuth'
import { toUserFacingMessage } from '../utils/userFacingError'

export interface RegisterPageProps {
  onGoLogin: () => void
}

export function RegisterPage({ onGoLogin }: RegisterPageProps) {
  const { register } = useAuth()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    clinicName: '',
    address: '',
    phone: '',
    slmcNumber: '',
    defaultConsultationFee: '1500',
    doctorFullName: '',
    email: '',
    password: '',
    doctorSlmcNumber: '',
  })

  const setField = (key: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setPending(true)
    try {
      await register({
        clinicName: form.clinicName,
        address: form.address,
        phone: form.phone,
        slmcNumber: form.slmcNumber,
        defaultConsultationFee: Number(form.defaultConsultationFee) || 0,
        doctorFullName: form.doctorFullName,
        email: form.email,
        password: form.password,
        doctorSlmcNumber: form.doctorSlmcNumber || undefined,
      })
    } catch (err) {
      setError(
        toUserFacingMessage(
          err,
          "Couldn't register the clinic. Please check the form and try again.",
          { context: 'credentials' },
        ),
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-canvas px-4 py-10">
      <div className="cp-card w-full max-w-2xl p-7 sm:p-9">
        <BrandMark variant="logo" className="h-14 w-full max-w-[17rem]" />
        <h1 className="cp-page-title mt-6">Register your clinic</h1>
        <p className="mt-2 text-base leading-relaxed text-muted">
          Creates a tenant, doctor owner account, and trial subscription.
        </p>

        <form
          className="mt-7 grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => void onSubmit(e)}
        >
          <label className="cp-label sm:col-span-2">
            Clinic name
            <input
              required
              minLength={2}
              value={form.clinicName}
              onChange={(e) => setField('clinicName', e.target.value)}
              className="cp-input mt-1"
            />
          </label>
          <label className="cp-label sm:col-span-2">
            Address
            <input
              required
              minLength={5}
              value={form.address}
              onChange={(e) => setField('address', e.target.value)}
              className="cp-input mt-1"
            />
          </label>
          <label className="cp-label">
            Clinic phone
            <input
              required
              minLength={7}
              value={form.phone}
              onChange={(e) => setField('phone', e.target.value)}
              className="cp-input mt-1"
            />
          </label>
          <label className="cp-label">
            Clinic SLMC
            <input
              required
              minLength={3}
              value={form.slmcNumber}
              onChange={(e) => setField('slmcNumber', e.target.value)}
              className="cp-input mt-1"
            />
          </label>
          <label className="cp-label">
            Default consult fee (LKR)
            <input
              type="number"
              min={0}
              value={form.defaultConsultationFee}
              onChange={(e) => setField('defaultConsultationFee', e.target.value)}
              className="cp-input mt-1"
            />
          </label>
          <label className="cp-label">
            Doctor full name
            <input
              required
              minLength={2}
              value={form.doctorFullName}
              onChange={(e) => setField('doctorFullName', e.target.value)}
              className="cp-input mt-1"
            />
          </label>
          <label className="cp-label">
            Doctor SLMC (optional)
            <input
              value={form.doctorSlmcNumber}
              onChange={(e) => setField('doctorSlmcNumber', e.target.value)}
              className="cp-input mt-1"
            />
          </label>
          <label className="cp-label">
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={form.email}
              onChange={(e) => setField('email', e.target.value)}
              className="cp-input mt-1"
            />
          </label>
          <label className="cp-label">
            Password
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setField('password', e.target.value)}
              className="cp-input mt-1"
            />
            <span className="mt-1 block text-xs font-normal text-muted">
              At least 8 characters, include a letter and a number.
            </span>
          </label>

          {error ? (
            <p className="rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger sm:col-span-2">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={pending}
            className="cp-btn-primary sm:col-span-2"
          >
            {pending ? 'Creating clinic…' : 'Create clinic & sign in'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-muted">
          Already registered?{' '}
          <button
            type="button"
            onClick={onGoLogin}
            className="cursor-pointer font-medium text-accent underline transition hover:opacity-80"
          >
            Sign in
          </button>
        </p>
      </div>
    </div>
  )
}

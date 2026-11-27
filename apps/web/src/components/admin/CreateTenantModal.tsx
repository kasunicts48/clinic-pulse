import { X } from 'lucide-react'
import { useEffect, useId, useState, type FormEvent } from 'react'
import type { CreateTenantInput } from '../../types/clinic'
import { PasswordInput } from '../ui/PasswordInput'

export interface CreateTenantModalProps {
  open: boolean
  isSubmitting?: boolean
  onClose: () => void
  onSubmit: (input: CreateTenantInput) => void
}

type FormState = {
  clinicName: string
  address: string
  phone: string
  slmcNumber: string
  defaultConsultationFee: string
  doctorFullName: string
  email: string
  password: string
}

const EMPTY: FormState = {
  clinicName: '',
  address: '',
  phone: '',
  slmcNumber: '',
  defaultConsultationFee: '0',
  doctorFullName: '',
  email: '',
  password: '',
}

export function CreateTenantModal({
  open,
  isSubmitting = false,
  onClose,
  onSubmit,
}: CreateTenantModalProps) {
  const titleId = useId()
  const [form, setForm] = useState<FormState>(EMPTY)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setForm(EMPTY)
    setError(null)
  }, [open])

  if (!open) return null

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const fee = Number(form.defaultConsultationFee)
    if (!form.clinicName.trim() || !form.address.trim() || !form.phone.trim()) {
      setError('Clinic name, address, and phone are required.')
      return
    }
    if (!form.slmcNumber.trim() || !form.doctorFullName.trim()) {
      setError('SLMC number and doctor full name are required.')
      return
    }
    if (!form.email.trim() || form.password.length < 8) {
      setError('Doctor email and a password of at least 8 characters are required.')
      return
    }
    if (!Number.isFinite(fee) || fee < 0) {
      setError('Consultation fee must be zero or greater.')
      return
    }
    setError(null)
    onSubmit({
      clinicName: form.clinicName.trim(),
      address: form.address.trim(),
      phone: form.phone.trim(),
      slmcNumber: form.slmcNumber.trim(),
      defaultConsultationFee: fee,
      doctorFullName: form.doctorFullName.trim(),
      email: form.email.trim(),
      password: form.password,
    })
  }

  const field =
    'w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label="Close create clinic modal"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex max-h-[min(92vh,40rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div>
            <h2 id={titleId} className="text-base font-semibold text-ink">
              Create clinic
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              Creates a tenant, trial subscription, and doctor login.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Close"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {error ? (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            ) : null}
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink-secondary">
                Clinic name
              </span>
              <input
                className={field}
                value={form.clinicName}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, clinicName: e.target.value }))
                }
                required
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink-secondary">
                Address
              </span>
              <input
                className={field}
                value={form.address}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, address: e.target.value }))
                }
                required
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-ink-secondary">
                  Phone
                </span>
                <input
                  className={field}
                  value={form.phone}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, phone: e.target.value }))
                  }
                  required
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-ink-secondary">
                  SLMC
                </span>
                <input
                  className={field}
                  value={form.slmcNumber}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, slmcNumber: e.target.value }))
                  }
                  required
                />
              </label>
            </div>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink-secondary">
                Default consultation fee (LKR)
              </span>
              <input
                type="number"
                min={0}
                step="1"
                className={field}
                value={form.defaultConsultationFee}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    defaultConsultationFee: e.target.value,
                  }))
                }
              />
            </label>
            <div className="border-t border-border pt-3">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
                Clinic doctor login
              </p>
              <label className="mb-3 block text-sm">
                <span className="mb-1 block font-medium text-ink-secondary">
                  Doctor full name
                </span>
                <input
                  className={field}
                  value={form.doctorFullName}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      doctorFullName: e.target.value,
                    }))
                  }
                  required
                />
              </label>
              <label className="mb-3 block text-sm">
                <span className="mb-1 block font-medium text-ink-secondary">
                  Email (username)
                </span>
                <input
                  type="email"
                  className={field}
                  value={form.email}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, email: e.target.value }))
                  }
                  autoComplete="off"
                  required
                />
              </label>
              <PasswordInput
                label="Password"
                value={form.password}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    password: event.target.value,
                  }))
                }
                autoComplete="new-password"
                required
                minLength={8}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-border px-4 py-3">
            <button
              type="button"
              className="cp-btn"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cp-btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Creating…' : 'Create clinic'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

import { X } from 'lucide-react'
import { useEffect, useId, useState, type FormEvent } from 'react'
import type {
  SubscriptionPlan,
  TenantDirectoryEntry,
  UpdateTenantInput,
} from '../../types/clinic'

export type EditTenantSubmitPayload = {
  profile: UpdateTenantInput
  planId: string | null
  planChanged: boolean
}

export interface EditTenantModalProps {
  open: boolean
  tenant: TenantDirectoryEntry | null
  plans: SubscriptionPlan[]
  isSubmitting?: boolean
  isAdjustingTrial?: boolean
  onClose: () => void
  onSubmit: (payload: EditTenantSubmitPayload) => void
  /** Positive days extend; negative days reduce. */
  onAdjustTrial: (days: number) => void
}

type FormState = {
  clinicName: string
  address: string
  phone: string
  slmcNumber: string
  defaultConsultationFee: string
  restrictAssistantRevenue: boolean
  planId: string
}

export function EditTenantModal({
  open,
  tenant,
  plans,
  isSubmitting = false,
  isAdjustingTrial = false,
  onClose,
  onSubmit,
  onAdjustTrial,
}: EditTenantModalProps) {
  const titleId = useId()
  const [form, setForm] = useState<FormState>({
    clinicName: '',
    address: '',
    phone: '',
    slmcNumber: '',
    defaultConsultationFee: '0',
    restrictAssistantRevenue: true,
    planId: '',
  })
  const [error, setError] = useState<string | null>(null)
  const [trialDays, setTrialDays] = useState('14')

  useEffect(() => {
    if (!open || !tenant) return
    setForm({
      clinicName: tenant.clinicName,
      address: tenant.address ?? '',
      phone: tenant.phone,
      slmcNumber: tenant.slmcNumber,
      defaultConsultationFee: String(tenant.defaultConsultationFee ?? 0),
      restrictAssistantRevenue: tenant.restrictAssistantRevenue ?? true,
      planId: tenant.subscription?.planId ?? '',
    })
    setTrialDays('14')
    setError(null)
  }, [open, tenant?.tenant_id])

  if (!open || !tenant) return null

  const activePlans = plans.filter((plan) => plan.isActive)
  const planOptions =
    form.planId && !activePlans.some((plan) => plan.id === form.planId)
      ? [
          ...activePlans,
          ...(plans.find((plan) => plan.id === form.planId)
            ? [plans.find((plan) => plan.id === form.planId)!]
            : []),
        ]
      : activePlans

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const fee = Number(form.defaultConsultationFee)
    if (!form.clinicName.trim() || !form.address.trim() || !form.phone.trim()) {
      setError('Clinic name, address, and phone are required.')
      return
    }
    if (!form.slmcNumber.trim()) {
      setError('SLMC number is required.')
      return
    }
    if (!Number.isFinite(fee) || fee < 0) {
      setError('Consultation fee must be zero or greater.')
      return
    }
    if (!form.planId) {
      setError('Select a subscription plan.')
      return
    }
    setError(null)
    const currentPlanId = tenant.subscription?.planId ?? ''
    onSubmit({
      profile: {
        clinicName: form.clinicName.trim(),
        address: form.address.trim(),
        phone: form.phone.trim(),
        slmcNumber: form.slmcNumber.trim(),
        defaultConsultationFee: fee,
        restrictAssistantRevenue: form.restrictAssistantRevenue,
      },
      planId: form.planId,
      planChanged: form.planId !== currentPlanId,
    })
  }

  const field =
    'w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label="Close edit clinic modal"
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
              Edit clinic
            </h2>
            <p className="mt-0.5 truncate text-sm text-muted">
              {tenant.clinicName}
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
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.restrictAssistantRevenue}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    restrictAssistantRevenue: e.target.checked,
                  }))
                }
              />
              Restrict assistant revenue visibility
            </label>

            <div className="border-t border-border pt-3">
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-ink-secondary">
                  Subscription plan
                </span>
                <select
                  className={field}
                  value={form.planId}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, planId: e.target.value }))
                  }
                  required
                >
                  <option value="" disabled>
                    Select plan
                  </option>
                  {planOptions.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} ({plan.code})
                      {!plan.isActive ? ' — inactive' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <p className="mt-1 text-xs text-muted">
                Changing plan activates it and resets the current billing
                period (trial or 30 days).
              </p>
            </div>

            <div className="border-t border-border pt-3">
              <p className="mb-1 text-sm font-medium text-ink-secondary">
                Adjust trial
              </p>
              <p className="mb-2 text-xs text-muted">
                Current expiry:{' '}
                {tenant.subscription?.currentPeriodEnd
                  ? new Date(
                      tenant.subscription.currentPeriodEnd,
                    ).toLocaleDateString()
                  : '—'}
                {tenant.subscription?.trialEndsAt
                  ? ` · trial ends ${new Date(tenant.subscription.trialEndsAt).toLocaleDateString()}`
                  : ''}
              </p>
              <div className="flex flex-wrap items-end gap-2">
                <label className="block min-w-[6rem] flex-1 text-sm">
                  <span className="mb-1 block text-xs text-muted">Days</span>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    className={field}
                    value={trialDays}
                    disabled={isSubmitting || isAdjustingTrial}
                    onChange={(e) => setTrialDays(e.target.value)}
                    aria-label="Trial days to extend or reduce"
                  />
                </label>
                <button
                  type="button"
                  className="cp-btn-primary"
                  disabled={isSubmitting || isAdjustingTrial}
                  onClick={() => {
                    const days = Number(trialDays)
                    if (!Number.isInteger(days) || days < 1 || days > 365) {
                      setError('Enter 1–365 days to extend or reduce the trial.')
                      return
                    }
                    setError(null)
                    onAdjustTrial(days)
                  }}
                >
                  {isAdjustingTrial ? 'Updating…' : 'Extend trial'}
                </button>
                <button
                  type="button"
                  className="cp-btn"
                  disabled={isSubmitting || isAdjustingTrial}
                  onClick={() => {
                    const days = Number(trialDays)
                    if (!Number.isInteger(days) || days < 1 || days > 365) {
                      setError('Enter 1–365 days to extend or reduce the trial.')
                      return
                    }
                    setError(null)
                    onAdjustTrial(-days)
                  }}
                >
                  Reduce trial
                </button>
              </div>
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
              {isSubmitting ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

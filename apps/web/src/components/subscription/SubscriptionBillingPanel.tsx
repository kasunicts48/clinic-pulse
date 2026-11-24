import { useMemo, useState } from 'react'
import type {
  ClinicSubscription,
  SubscriptionInvoice,
  SubscriptionPayment,
  SubscriptionPlan,
} from '../../types/clinic'
import {
  humanizeCode,
  subscriptionPaymentMethodLabel,
  subscriptionPaymentStatusLabel,
  subscriptionStatusLabel,
} from '../../utils/displayLabels'

export interface SubscriptionBillingPanelProps {
  subscription?: ClinicSubscription
  plans: SubscriptionPlan[]
  payments: SubscriptionPayment[]
  invoices: SubscriptionInvoice[]
  isBusy?: boolean
  errorMessage?: string
  statusMessage?: string
  onSubmitBankTransfer: (input: {
    planCode: string
    amount: number
    bankReference: string
    slipUrl?: string
    payerNote?: string
  }) => void
  onCreateCheckout: (planCode: string) => void
}

function money(amount: number, currency: string): string {
  return `${amount.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ${currency}`
}

function formatWhen(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString()
}

export function SubscriptionBillingPanel({
  subscription,
  plans,
  payments,
  invoices,
  isBusy,
  errorMessage,
  statusMessage,
  onSubmitBankTransfer,
  onCreateCheckout,
}: SubscriptionBillingPanelProps) {
  const paidPlans = useMemo(
    () => plans.filter((plan) => plan.code !== 'TRIAL' && plan.priceMonthly > 0),
    [plans],
  )
  const [planCode, setPlanCode] = useState(paidPlans[0]?.code ?? 'BASIC_SOLO')
  const [bankReference, setBankReference] = useState('')
  const [slipUrl, setSlipUrl] = useState('')
  const [payerNote, setPayerNote] = useState('')

  const selectedPlan =
    paidPlans.find((plan) => plan.code === planCode) ?? paidPlans[0]

  return (
    <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <section className="space-y-3.5">
        <header>
          <h2 className="text-lg font-bold tracking-tight text-ink">
            Subscription & billing
          </h2>
          <p className="cp-section-sub mt-1">
            Choose a plan, submit a bank transfer slip/reference for admin
            approval, or open card checkout. Invoices and receipts are generated
            automatically.
          </p>
        </header>

        {subscription ? (
          <div className="cp-card p-3.5 text-sm">
            <p className="font-semibold text-ink">
              Current: {subscription.plan.name}{' '}
              <span className="text-xs font-medium text-muted">
                ({subscriptionStatusLabel(subscription.status)})
              </span>
            </p>
            <p className="mt-1.5 text-muted">
              Writes{' '}
              {subscription.writeAccessAllowed ? (
                <span className="font-semibold text-emerald-700">allowed</span>
              ) : (
                <span className="font-semibold text-red-700">
                  blocked — read/export only
                </span>
              )}
            </p>
          </div>
        ) : null}

        {errorMessage ? (
          <p className="rounded-2xl border border-danger/30 bg-danger-soft px-4 py-2.5 text-sm text-danger">
            {errorMessage}
          </p>
        ) : null}
        {statusMessage ? (
          <p className="rounded-2xl border border-emerald-200 bg-success-soft px-4 py-2.5 text-sm text-success">
            {statusMessage}
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          {paidPlans.map((plan) => {
            const selected = plan.code === selectedPlan?.code
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => setPlanCode(plan.code)}
                className={`cursor-pointer rounded-2xl border p-3.5 text-left transition duration-200 active:scale-[0.99] ${
                  selected
                    ? 'border-accent bg-accent text-white shadow-sm dark:text-slate-950'
                    : 'border-border bg-surface text-ink hover:border-border-strong hover:bg-surface-muted'
                }`}
              >
                <p className="text-sm font-semibold">{plan.name}</p>
                <p
                  className={`mt-1 text-xs leading-snug ${selected ? 'text-white/80' : 'text-muted'}`}
                >
                  {plan.description}
                </p>
                <p className="cp-tabular mt-2.5 text-base font-bold">
                  {money(plan.priceMonthly, plan.currency)}
                  <span className="text-xs font-medium opacity-80"> / mo</span>
                </p>
              </button>
            )
          })}
        </div>

        <form
          className="cp-card space-y-3 p-3.5"
          onSubmit={(event) => {
            event.preventDefault()
            if (!selectedPlan) return
            onSubmitBankTransfer({
              planCode: selectedPlan.code,
              amount: selectedPlan.priceMonthly,
              bankReference: bankReference.trim(),
              slipUrl: slipUrl.trim() || undefined,
              payerNote: payerNote.trim() || undefined,
            })
          }}
        >
          <h3 className="text-base font-semibold text-ink">
            Bank transfer (manual approval)
          </h3>
          <label className="cp-label">
            Transfer reference
            <input
              required
              minLength={3}
              value={bankReference}
              onChange={(event) => setBankReference(event.target.value)}
              className="cp-input mt-1.5"
              placeholder="e.g. BOC-REF-88421"
            />
          </label>
          <label className="cp-label">
            Slip URL (optional)
            <input
              value={slipUrl}
              onChange={(event) => setSlipUrl(event.target.value)}
              className="cp-input mt-1.5"
              placeholder="https://…"
            />
          </label>
          <label className="cp-label">
            Note (optional)
            <textarea
              value={payerNote}
              onChange={(event) => setPayerNote(event.target.value)}
              rows={2}
              className="cp-input mt-1.5"
            />
          </label>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="submit"
              disabled={isBusy || !selectedPlan}
              className="cp-btn-primary"
            >
              Submit transfer for approval
              {selectedPlan
                ? ` · ${money(selectedPlan.priceMonthly, selectedPlan.currency)}`
                : ''}
            </button>
            <button
              type="button"
              disabled={isBusy || !selectedPlan}
              onClick={() =>
                selectedPlan && onCreateCheckout(selectedPlan.code)
              }
              className="cp-btn"
            >
              Pay by card (checkout)
            </button>
          </div>
        </form>
      </section>

      <aside className="space-y-3.5">
        <section className="cp-card p-3.5">
          <h3 className="cp-section-title">Recent payments</h3>
          <ul className="mt-3 space-y-2.5">
            {payments.length === 0 ? (
              <li className="text-sm text-muted">No payments yet.</li>
            ) : (
              payments.slice(0, 8).map((payment) => (
                <li
                  key={payment.id}
                  className="rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-xs text-ink-secondary"
                >
                  <p className="font-medium">
                    {subscriptionPaymentMethodLabel(payment.method)} ·{' '}
                    {subscriptionPaymentStatusLabel(payment.status)}
                  </p>
                  <p>
                    {money(payment.amount, payment.currency)}
                    {payment.bankReference
                      ? ` · ref ${payment.bankReference}`
                      : ''}
                  </p>
                  <p className="text-muted">
                    {formatWhen(payment.createdAt)}
                  </p>
                </li>
              ))
            )}
          </ul>
        </section>

        <section className="cp-card p-3.5">
          <h3 className="cp-section-title">Invoices & receipts</h3>
          <ul className="mt-3 space-y-2">
            {invoices.length === 0 ? (
              <li className="text-sm text-muted">No invoices yet.</li>
            ) : (
              invoices.slice(0, 8).map((invoice) => (
                <li
                  key={invoice.id}
                  className="rounded border border-border bg-canvas px-3 py-2 text-xs text-ink-secondary"
                >
                  <p className="font-medium">
                    {humanizeCode(invoice.type)} · {invoice.number}
                  </p>
                  <p>
                    {money(invoice.amount, invoice.currency)} · issued{' '}
                    {formatWhen(invoice.issuedAt)}
                  </p>
                </li>
              ))
            )}
          </ul>
        </section>
      </aside>
    </div>
  )
}

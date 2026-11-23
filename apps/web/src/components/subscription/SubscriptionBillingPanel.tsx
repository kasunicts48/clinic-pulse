import { useMemo, useState } from 'react'
import type {
  ClinicSubscription,
  SubscriptionInvoice,
  SubscriptionPayment,
  SubscriptionPlan,
} from '../../types/clinic'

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
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1.1fr_0.9fr]">
      <section className="space-y-4">
        <header>
          <h2 className="text-lg font-semibold text-ink">
            Subscription & billing
          </h2>
          <p className="mt-1 text-sm text-muted">
            Choose a plan, submit a bank transfer slip/reference for admin
            approval, or open card checkout. Invoices and receipts are generated
            automatically.
          </p>
        </header>

        {subscription ? (
          <div className="rounded-lg border border-border bg-surface p-4 text-sm">
            <p className="font-medium text-ink">
              Current: {subscription.plan.name}{' '}
              <span className="font-mono text-xs text-muted">
                ({subscription.status})
              </span>
            </p>
            <p className="mt-1 text-muted">
              Writes{' '}
              {subscription.writeAccessAllowed ? (
                <span className="font-medium text-emerald-700">allowed</span>
              ) : (
                <span className="font-medium text-red-700">
                  blocked — read/export only
                </span>
              )}
            </p>
          </div>
        ) : null}

        {errorMessage ? (
          <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
            {errorMessage}
          </p>
        ) : null}
        {statusMessage ? (
          <p className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            {statusMessage}
          </p>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          {paidPlans.map((plan) => {
            const selected = plan.code === selectedPlan?.code
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => setPlanCode(plan.code)}
                className={`rounded-lg border p-4 text-left transition ${
                  selected
                    ? 'border-accent bg-accent text-white dark:text-gray-950'
                    : 'border-border bg-surface text-ink hover:border-border-strong'
                }`}
              >
                <p className="text-sm font-semibold">{plan.name}</p>
                <p
                  className={`mt-1 text-xs ${selected ? 'text-white/80' : 'text-muted'}`}
                >
                  {plan.description}
                </p>
                <p className="mt-3 text-base font-semibold">
                  {money(plan.priceMonthly, plan.currency)}
                  <span className="text-xs font-normal opacity-80"> / mo</span>
                </p>
              </button>
            )
          })}
        </div>

        <form
          className="space-y-3 rounded-lg border border-border bg-surface p-4"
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
          <label className="block text-sm font-medium text-ink-secondary">
            Transfer reference
            <input
              required
              minLength={3}
              value={bankReference}
              onChange={(event) => setBankReference(event.target.value)}
              className="mt-1 w-full rounded-md border border-border-strong px-3 py-2 text-sm"
              placeholder="e.g. BOC-REF-88421"
            />
          </label>
          <label className="block text-sm font-medium text-ink-secondary">
            Slip URL (optional)
            <input
              value={slipUrl}
              onChange={(event) => setSlipUrl(event.target.value)}
              className="mt-1 w-full rounded-md border border-border-strong px-3 py-2 text-sm"
              placeholder="https://…"
            />
          </label>
          <label className="block text-sm font-medium text-ink-secondary">
            Note (optional)
            <textarea
              value={payerNote}
              onChange={(event) => setPayerNote(event.target.value)}
              rows={2}
              className="mt-1 w-full rounded-md border border-border-strong px-3 py-2 text-sm"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={isBusy || !selectedPlan}
              className="rounded-md bg-accent px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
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
              className="rounded-md border border-border-strong bg-surface px-3 py-2 text-xs font-medium text-ink disabled:opacity-50"
            >
              Pay by card (checkout)
            </button>
          </div>
        </form>
      </section>

      <aside className="space-y-4">
        <section className="rounded-lg border border-border bg-surface p-4">
          <h3 className="text-base font-semibold text-ink">
            Recent payments
          </h3>
          <ul className="mt-3 space-y-2">
            {payments.length === 0 ? (
              <li className="text-sm text-muted">No payments yet.</li>
            ) : (
              payments.slice(0, 8).map((payment) => (
                <li
                  key={payment.id}
                  className="rounded border border-border bg-canvas px-3 py-2 text-xs text-ink-secondary"
                >
                  <p className="font-medium">
                    {payment.method} · {payment.status}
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

        <section className="rounded-lg border border-border bg-surface p-4">
          <h3 className="text-base font-semibold text-ink">
            Invoices & receipts
          </h3>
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
                    {invoice.type} · {invoice.number}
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

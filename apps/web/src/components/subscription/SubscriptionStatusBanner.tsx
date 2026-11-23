import { AlertTriangle, CheckCircle2, Clock3, Lock, PauseCircle } from 'lucide-react'
import type { ClinicSubscription, SubscriptionStatus } from '../../types/clinic'

export interface SubscriptionStatusBannerProps {
  subscription?: ClinicSubscription
  isLoading?: boolean
  onManageBilling?: () => void
}

const STATUS_COPY: Record<
  SubscriptionStatus,
  { title: string; detail: string; tone: string; Icon: typeof CheckCircle2 }
> = {
  TRIAL: {
    title: 'Trial active',
    detail: 'Full clinic writes enabled during your trial window.',
    tone: 'border-sky-300 bg-sky-50 text-sky-950 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-100',
    Icon: Clock3,
  },
  ACTIVE: {
    title: 'Subscription active',
    detail: 'Plan is in good standing. Writes and exports are available.',
    tone: 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100',
    Icon: CheckCircle2,
  },
  GRACE_PERIOD: {
    title: 'Grace period',
    detail:
      'Billing period ended. Writes still allowed — renew soon to avoid read-only mode.',
    tone: 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100',
    Icon: AlertTriangle,
  },
  EXPIRED: {
    title: 'Subscription expired',
    detail:
      'Writes are blocked. Read and export remain available. Renew to restore clinical updates.',
    tone: 'border-red-400 bg-red-50 text-red-950 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100',
    Icon: Lock,
  },
  SUSPENDED: {
    title: 'Subscription suspended',
    detail:
      'Account suspended by admin. Read and export remain available until restored.',
    tone: 'border-border-strong bg-surface-muted text-ink',
    Icon: PauseCircle,
  },
}

function formatDate(iso?: string): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function SubscriptionStatusBanner({
  subscription,
  isLoading,
  onManageBilling,
}: SubscriptionStatusBannerProps) {
  if (isLoading) {
    return (
      <div className="border-b border-border bg-canvas px-4 py-2 text-xs text-muted sm:px-6">
        Checking subscription status…
      </div>
    )
  }

  if (!subscription) {
    return null
  }

  const meta = STATUS_COPY[subscription.status]
  const Icon = meta.Icon
  const showRestriction =
    !subscription.writeAccessAllowed ||
    subscription.status === 'GRACE_PERIOD'

  return (
    <div
      className={`border-b px-4 py-2.5 sm:px-6 ${meta.tone}`}
      role="status"
      aria-live="polite"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-semibold">
              {meta.title}
              <span className="ml-2 font-normal text-current/80">
                · {subscription.plan.name}
              </span>
            </p>
            <p className="text-xs leading-relaxed text-current/90">
              {meta.detail}
              {showRestriction ? (
                <span className="ml-1">
                  Period ends {formatDate(subscription.currentPeriodEnd)}
                  {subscription.gracePeriodEndsAt
                    ? ` · grace until ${formatDate(subscription.gracePeriodEndsAt)}`
                    : ''}
                  .
                </span>
              ) : (
                <span className="ml-1">
                  Renews / ends {formatDate(subscription.currentPeriodEnd)}.
                </span>
              )}
            </p>
          </div>
        </div>
        {onManageBilling ? (
          <button
            type="button"
            onClick={onManageBilling}
            className="shrink-0 rounded-md border border-current/30 bg-surface/70 px-3.5 py-2 text-sm font-medium hover:bg-surface"
          >
            Manage billing
          </button>
        ) : null}
      </div>
    </div>
  )
}

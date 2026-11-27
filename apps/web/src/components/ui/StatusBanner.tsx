import { X } from 'lucide-react'

export type StatusTone = 'neutral' | 'error' | 'success'

export interface StatusBannerProps {
  message: string
  tone?: StatusTone
  className?: string
  /** When set, shows a dismiss control for sticky inline errors. */
  onDismiss?: () => void
}

const toneClass: Record<StatusTone, string> = {
  neutral: 'border-border bg-surface text-muted',
  error: 'border-danger/30 bg-danger-soft text-danger',
  success:
    'border-emerald-200 bg-success-soft text-success dark:border-emerald-800',
}

/**
 * Inline form/section feedback (not for global action toasts — use `notify`).
 */
export function StatusBanner({
  message,
  tone = 'neutral',
  className = '',
  onDismiss,
}: StatusBannerProps) {
  if (!message.trim()) {
    return null
  }

  const isError = tone === 'error'

  return (
    <div
      className={`rounded-xl border px-3 py-1.5 text-sm leading-snug ${toneClass[tone]} ${
        isError ? 'sticky top-0 z-20 shadow-sm' : ''
      } ${className}`}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
    >
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1">{message}</p>
        {onDismiss ? (
          <button
            type="button"
            className="shrink-0 rounded-lg p-0.5 text-current/70 transition hover:bg-black/5 hover:text-current dark:hover:bg-white/10"
            aria-label="Dismiss"
            onClick={onDismiss}
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        ) : null}
      </div>
    </div>
  )
}

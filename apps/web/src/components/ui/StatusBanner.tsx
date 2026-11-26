export type StatusTone = 'neutral' | 'error' | 'success'

export interface StatusBannerProps {
  message: string
  tone?: StatusTone
  className?: string
}

const toneClass: Record<StatusTone, string> = {
  neutral: 'border-border bg-surface text-muted',
  error: 'border-danger/30 bg-danger-soft text-danger',
  success:
    'border-emerald-200 bg-success-soft text-success dark:border-emerald-800',
}

export function StatusBanner({
  message,
  tone = 'neutral',
  className = '',
}: StatusBannerProps) {
  if (!message.trim()) {
    return null
  }

  return (
    <p
      className={`rounded-xl border px-3 py-1.5 text-sm leading-snug ${toneClass[tone]} ${
        tone === 'error' ? 'sticky top-0 z-20 shadow-sm' : ''
      } ${className}`}
      role="status"
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
    >
      {message}
    </p>
  )
}

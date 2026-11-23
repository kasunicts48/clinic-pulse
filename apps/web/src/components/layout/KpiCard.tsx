import type { ReactNode } from 'react'

export interface KpiCardProps {
  label: string
  value: ReactNode
  hint?: string
  tone?: 'default' | 'accent' | 'warning' | 'danger' | 'success'
}

const toneClass: Record<NonNullable<KpiCardProps['tone']>, string> = {
  default: 'text-ink',
  accent: 'text-accent',
  warning: 'text-warning',
  danger: 'text-danger',
  success: 'text-success',
}

export function KpiCard({ label, value, hint, tone = 'default' }: KpiCardProps) {
  return (
    <div className="cp-kpi">
      <p className="text-sm font-medium tracking-wide text-muted uppercase">
        {label}
      </p>
      <p className={`mt-2 text-3xl font-semibold tabular-nums ${toneClass[tone]}`}>
        {value}
      </p>
      {hint ? <p className="mt-1 text-sm text-muted">{hint}</p> : null}
    </div>
  )
}

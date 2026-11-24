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
      <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">
        {label}
      </p>
      <p
        className={`cp-tabular mt-1.5 text-2xl font-bold tracking-tight ${toneClass[tone]}`}
      >
        {value}
      </p>
      {hint ? (
        <p className="mt-1 text-xs leading-snug text-muted">{hint}</p>
      ) : null}
    </div>
  )
}

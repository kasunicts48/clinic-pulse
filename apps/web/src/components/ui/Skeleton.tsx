import type { ReactNode } from 'react'

export interface SkeletonProps {
  className?: string
  /** Rounded pill vs sharp kinetic bar */
  rounded?: 'md' | 'lg' | 'full'
}

/** Single kinetic bone — directional shimmer. */
export function Skeleton({ className = '', rounded = 'md' }: SkeletonProps) {
  const radius =
    rounded === 'full'
      ? 'rounded-full'
      : rounded === 'lg'
        ? 'rounded-lg'
        : 'rounded-md'
  return (
    <span
      aria-hidden="true"
      className={`cp-skeleton ${radius} ${className}`.trim()}
    />
  )
}

export interface SkeletonBlockProps {
  label?: string
  className?: string
  children: ReactNode
}

/** Accessible wrapper for skeleton layouts. */
export function SkeletonBlock({
  label = 'Loading',
  className = '',
  children,
}: SkeletonBlockProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className={className}
    >
      <span className="sr-only">{label}</span>
      {children}
    </div>
  )
}

/** Directory / queue / template list placeholder. */
export function SkeletonList({
  rows = 6,
  label = 'Loading',
}: {
  rows?: number
  label?: string
}) {
  return (
    <SkeletonBlock label={label} className="divide-y divide-border">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="space-y-2 cp-section-chrome">
          <Skeleton className="h-4 w-[55%]" />
          <Skeleton className="h-3 w-[40%]" />
          <Skeleton className="h-3 w-[28%]" />
        </div>
      ))}
    </SkeletonBlock>
  )
}

/** Table-style placeholder (inventory / staff / admin). */
export function SkeletonTable({
  rows = 5,
  cols = 5,
  label = 'Loading',
}: {
  rows?: number
  cols?: number
  label?: string
}) {
  return (
    <SkeletonBlock label={label} className="overflow-hidden p-3">
      <div
        className="mb-3 grid gap-2"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: cols }, (_, index) => (
          <Skeleton key={`h-${index}`} className="h-3 w-full" />
        ))}
      </div>
      <div className="space-y-3">
        {Array.from({ length: rows }, (_, row) => (
          <div
            key={row}
            className="grid gap-2"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: cols }, (_, col) => (
              <Skeleton
                key={`${row}-${col}`}
                className={`h-4 ${col === 0 ? 'w-[90%]' : 'w-full'}`}
              />
            ))}
          </div>
        ))}
      </div>
    </SkeletonBlock>
  )
}

/** KPI / summary card grid. */
export function SkeletonCards({
  count = 4,
  label = 'Loading',
}: {
  count?: number
  label?: string
}) {
  return (
    <SkeletonBlock
      label={label}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="relative overflow-hidden rounded-lg border border-border bg-surface p-3.5 sm:p-4"
        >
          <div className="cp-skeleton-slash" aria-hidden="true" />
          <Skeleton className="mb-3 h-3 w-24" />
          <Skeleton className="h-7 w-16" />
        </div>
      ))}
    </SkeletonBlock>
  )
}

/** Patient / detail profile placeholder. */
export function SkeletonProfile({ label = 'Loading' }: { label?: string }) {
  return (
    <SkeletonBlock label={label} className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-6 w-[45%]" />
          <Skeleton className="h-3 w-[60%]" />
          <Skeleton className="h-3 w-[50%]" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-24" />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-24 w-full rounded-lg" />
        <Skeleton className="h-24 w-full rounded-lg" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-12 w-full rounded-lg" />
        <Skeleton className="h-12 w-full rounded-lg" />
        <Skeleton className="h-12 w-[85%] rounded-lg" />
      </div>
    </SkeletonBlock>
  )
}

/** Thin banner / header strip. */
export function SkeletonBanner({ label = 'Loading' }: { label?: string }) {
  return (
    <SkeletonBlock
      label={label}
      className="flex items-center gap-3 cp-section-chrome sm:px-5"
    >
      <Skeleton className="h-4 w-4 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-3.5 w-[40%]" />
        <Skeleton className="h-3 w-[65%]" />
      </div>
      <Skeleton className="hidden h-9 w-28 sm:block" />
    </SkeletonBlock>
  )
}

/** Compact inline bone (counts / chips). */
export function SkeletonInline({
  className = 'h-3 w-16',
  label = 'Loading',
}: {
  className?: string
  label?: string
}) {
  return (
    <SkeletonBlock label={label} className="inline-flex items-center">
      <Skeleton className={className} />
    </SkeletonBlock>
  )
}

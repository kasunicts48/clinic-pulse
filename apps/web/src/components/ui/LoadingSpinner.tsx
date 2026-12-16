export interface LoadingSpinnerProps {
  /** Accessible label for screen readers (and optional visible caption). */
  label?: string
  /** Visual size of the ring. */
  size?: 'sm' | 'md' | 'lg'
  /** Centered block layout for page/section loading. */
  block?: boolean
  /** Show the label next to/under the spinner (default: false — sr-only). */
  showLabel?: boolean
  className?: string
}

const SIZE_CLASS: Record<NonNullable<LoadingSpinnerProps['size']>, string> = {
  sm: 'h-4 w-4 border-[2px]',
  md: 'h-6 w-6 border-[2.5px]',
  lg: 'h-9 w-9 border-[3px]',
}

/**
 * Kinetic Minimalism loading indicator — crisp accent ring, directional spin.
 */
export function LoadingSpinner({
  label = 'Loading',
  size = 'md',
  block = false,
  showLabel = false,
  className = '',
}: LoadingSpinnerProps) {
  const ring = (
    <span
      className={`cp-spinner ${SIZE_CLASS[size]} ${className}`.trim()}
      role="status"
      aria-label={label}
    >
      <span className="sr-only">{label}</span>
    </span>
  )

  if (!block) {
    if (!showLabel) return ring
    return (
      <span className="inline-flex items-center gap-2 text-sm text-muted">
        {ring}
        <span aria-hidden="true">{label}</span>
      </span>
    )
  }

  return (
    <div className="flex flex-col items-center justify-center gap-3 px-4 py-8">
      {ring}
      {showLabel ? (
        <p className="text-sm tracking-tight text-muted" aria-hidden="true">
          {label}
        </p>
      ) : null}
    </div>
  )
}

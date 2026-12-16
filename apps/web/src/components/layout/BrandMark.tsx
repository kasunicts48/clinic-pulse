export type BrandMarkVariant = 'icon' | 'logo'

export interface BrandMarkProps {
  variant?: BrandMarkVariant
  className?: string
  imgClassName?: string
  title?: string
}

/** Brand art from public/clinicpulse-*.png (favicon uses the mark). */
const SRC: Record<BrandMarkVariant, string> = {
  icon: '/clinicpulse-mark.png',
  logo: '/clinicpulse-logo.png',
}

/**
 * Wordmark navy “Clinic” text sinks on blue dark UI; black plates also merge.
 * Dark mode uses screen blend (no extra background) so black drops out and
 * navy/cyan lift against the surface.
 */
export function BrandMark({
  variant = 'icon',
  className = '',
  imgClassName = '',
  title = 'ClinicPulse',
}: BrandMarkProps) {
  return (
    <span
      className={`inline-flex items-center justify-center bg-transparent ${className}`}
      title={title}
    >
      <img
        src={SRC[variant]}
        alt={title}
        className={`block h-full w-full object-contain object-center dark:mix-blend-screen dark:brightness-110 ${imgClassName}`}
        draggable={false}
      />
    </span>
  )
}

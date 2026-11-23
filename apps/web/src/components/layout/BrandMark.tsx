export type BrandMarkVariant = 'icon' | 'logo'

export interface BrandMarkProps {
  variant?: BrandMarkVariant
  className?: string
  imgClassName?: string
  title?: string
}

/** Transparent-background brand art (black plate removed). */
const SRC: Record<BrandMarkVariant, string> = {
  icon: '/brand/clinicpulse-icon-clear.png?v=2',
  logo: '/brand/clinicpulse-logo-clear.png?v=2',
}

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
        className={`block h-full w-full bg-transparent object-contain object-center ${imgClassName}`}
        draggable={false}
      />
    </span>
  )
}

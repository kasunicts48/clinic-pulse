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

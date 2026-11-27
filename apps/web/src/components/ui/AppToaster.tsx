import { Toaster } from 'sonner'
import { useTheme } from '../../hooks/useTheme'
import { NOTIFY_AUTO_MS } from '../../utils/notify'

/**
 * Global Sonner host. Theme follows ClinicPulse light/dark class.
 */
export function AppToaster() {
  const { isDark } = useTheme()

  return (
    <Toaster
      theme={isDark ? 'dark' : 'light'}
      position="bottom-center"
      richColors
      closeButton
      visibleToasts={3}
      toastOptions={{
        duration: NOTIFY_AUTO_MS,
      }}
    />
  )
}

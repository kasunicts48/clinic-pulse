import { Toaster } from 'sonner'
import { useTheme } from '../../hooks/useTheme'
import { NOTIFY_AUTO_MS } from '../../utils/notify'

/**
 * Global Sonner host. Theme follows ClinicPulse light/dark tokens
 * (see `.cp-toaster` styles in index.css).
 */
export function AppToaster() {
  const { isDark } = useTheme()

  return (
    <Toaster
      theme={isDark ? 'dark' : 'light'}
      position="bottom-center"
      closeButton
      visibleToasts={3}
      className="cp-toaster"
      toastOptions={{
        duration: NOTIFY_AUTO_MS,
        classNames: {
          toast: 'cp-toast',
          title: 'cp-toast-title',
          description: 'cp-toast-description',
          success: 'cp-toast-success',
          error: 'cp-toast-error',
          info: 'cp-toast-info',
          warning: 'cp-toast-warning',
          closeButton: 'cp-toast-close',
          actionButton: 'cp-toast-action',
          cancelButton: 'cp-toast-cancel',
        },
      }}
    />
  )
}

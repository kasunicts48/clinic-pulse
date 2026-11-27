import { toast, type ExternalToast } from 'sonner'

/** Default auto-dismiss for routine success / info. */
export const NOTIFY_AUTO_MS = 5500

/** Longer window when an action (e.g. Undo) is present. */
export const NOTIFY_ACTION_MS = 7000

type NotifyAction = NonNullable<ExternalToast['action']>

type NotifyOptions = {
  description?: string
  action?: NotifyAction
  id?: string | number
}

function withDefaults(
  options: NotifyOptions | undefined,
  duration: number,
): ExternalToast {
  return {
    description: options?.description,
    action: options?.action,
    id: options?.id,
    duration,
  }
}

export type NotifyTone = 'neutral' | 'error' | 'success'

export const notify = {
  success(message: string, options?: NotifyOptions) {
    const duration = options?.action ? NOTIFY_ACTION_MS : NOTIFY_AUTO_MS
    return toast.success(message, withDefaults(options, duration))
  },

  info(message: string, options?: NotifyOptions) {
    const duration = options?.action ? NOTIFY_ACTION_MS : NOTIFY_AUTO_MS
    return toast.info(message, withDefaults(options, duration))
  },

  message(message: string, options?: NotifyOptions) {
    const duration = options?.action ? NOTIFY_ACTION_MS : NOTIFY_AUTO_MS
    return toast.message(message, withDefaults(options, duration))
  },

  /** Sticky until dismissed — critical errors, limits, auth failures shown as toasts. */
  error(message: string, options?: Omit<NotifyOptions, 'action'> & { action?: NotifyAction }) {
    return toast.error(message, {
      ...withDefaults(options, Number.POSITIVE_INFINITY),
      closeButton: true,
    })
  },

  dismiss(id?: string | number) {
    toast.dismiss(id)
  },
}

/** Drop-in for former page `setStatus(message, tone)` helpers. */
export function notifyStatus(
  message: string,
  tone: NotifyTone = 'neutral',
  description?: string,
): void {
  if (tone === 'error') {
    notify.error(message, description ? { description } : undefined)
    return
  }
  if (tone === 'success') {
    notify.success(message, description ? { description } : undefined)
    return
  }
  notify.message(message, description ? { description } : undefined)
}

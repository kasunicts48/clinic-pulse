import { LogOut } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useConfirm } from '../../hooks/useConfirm'
import type { UserRole } from '../../types/clinic'
import { userRoleLabel } from '../../utils/displayLabels'
import { RolePreviewSwitcher } from './RolePreviewSwitcher'
import { ThemeToggle } from './ThemeToggle'

export interface AppHeaderProps {
  title: string
  subtitle?: string
  /** Real JWT session role (shown on account badge; never the preview). */
  role: UserRole
  userName: string
  actions?: ReactNode
  onLogout: () => void
}

const CLOCK_TICK_MS = 30_000

function formatClinicClock(now: Date): string {
  const datePart = now.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  const timePart = now.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })
  return `${datePart} · ${timePart}`
}

export function AppHeader({
  title,
  subtitle,
  role,
  userName,
  actions,
  onLogout,
}: AppHeaderProps) {
  const confirm = useConfirm()
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date())
    }, CLOCK_TICK_MS)
    return () => window.clearInterval(id)
  }, [])

  const clockLabel = formatClinicClock(now)

  return (
    <header className="cp-no-print sticky top-0 z-30 border-b border-border bg-surface/95 px-4 py-2.5 backdrop-blur sm:px-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold tracking-tight text-ink sm:text-xl">
            {title}
          </h1>
          {subtitle ? (
            <p className="truncate text-xs leading-snug text-muted">{subtitle}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {actions}
          <RolePreviewSwitcher />
          <time
            dateTime={now.toISOString()}
            title="Current local date and time (display only)"
            className="inline-flex max-w-full items-center rounded-xl border border-border bg-surface-muted/60 px-2.5 py-1.5 font-mono text-[11px] leading-none text-ink-secondary tabular-nums sm:text-xs"
          >
            {clockLabel}
          </time>
          <span
            className="cp-badge max-w-[14rem] truncate"
            title={`${userName} · ${userRoleLabel(role)} (signed-in role)`}
          >
            {userName.split(' ')[0]} · {userRoleLabel(role)}
          </span>
          <ThemeToggle />
          <button
            type="button"
            className="cp-btn"
            onClick={() => {
              void (async () => {
                const ok = await confirm({
                  title: 'Log out?',
                  description: `Sign out ${userName} from ClinicPulse on this device.`,
                  confirmLabel: 'Log out',
                  tone: 'danger',
                })
                if (!ok) return
                onLogout()
              })()
            }}
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>
      </div>
    </header>
  )
}

import { LogOut } from 'lucide-react'
import type { ReactNode } from 'react'
import { useConfirm } from '../../hooks/useConfirm'
import type { UserRole } from '../../types/clinic'
import { ThemeToggle } from './ThemeToggle'

export interface AppHeaderProps {
  title: string
  subtitle?: string
  role: UserRole
  userName: string
  actions?: ReactNode
  onLogout: () => void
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

  return (
    <header className="cp-no-print sticky top-0 z-30 border-b border-border bg-surface/95 px-4 py-3 backdrop-blur sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold text-ink sm:text-xl">
            {title}
          </h1>
          {subtitle ? (
            <p className="truncate text-sm text-muted">{subtitle}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {actions}
          <span className="cp-badge max-w-[12rem] truncate" title={`${userName} · ${role}`}>
            {userName.split(' ')[0]} · {role.replace('CLINIC_', '')}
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

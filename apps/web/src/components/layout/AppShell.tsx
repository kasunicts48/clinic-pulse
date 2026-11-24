import { useState, type ReactNode } from 'react'
import type { ClinicSubscription, UserRole } from '../../types/clinic'
import { AppHeader } from './AppHeader'
import { AppSidebar, type AppNavId } from './AppSidebar'

export interface AppShellProps {
  activeView: AppNavId
  onNavigate: (id: AppNavId) => void
  role: UserRole
  userName: string
  clinicName?: string
  subscription?: ClinicSubscription
  badges?: Partial<Record<AppNavId, number>>
  title: string
  subtitle?: string
  headerActions?: ReactNode
  banner?: ReactNode
  onLogout: () => void
  children: ReactNode
}

export function AppShell({
  activeView,
  onNavigate,
  role,
  userName,
  clinicName,
  subscription,
  badges,
  title,
  subtitle,
  headerActions,
  banner,
  onLogout,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false)

  return (
    <div className="flex min-h-svh gap-0 bg-canvas text-ink">
      <AppSidebar
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((value) => !value)}
        activeView={activeView}
        onNavigate={onNavigate}
        role={role}
        userName={userName}
        clinicName={clinicName}
        subscription={subscription}
        badges={badges}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="cp-main-frame">
          <AppHeader
            title={title}
            subtitle={subtitle}
            role={role}
            userName={userName}
            actions={headerActions}
            onLogout={onLogout}
          />
          {banner}
          <main className="min-h-0 flex-1 overflow-auto bg-canvas/40">
            {children}
          </main>
        </div>
      </div>
    </div>
  )
}

export type { AppNavId }

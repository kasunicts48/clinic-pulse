import {
  ClipboardList,
  LayoutDashboard,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Pill,
  Shield,
  Stethoscope,
  Wallet,
} from 'lucide-react'
import type { ClinicSubscription, UserRole } from '../../types/clinic'
import { BrandMark } from './BrandMark'

export type AppNavId =
  | 'queue'
  | 'consultation'
  | 'inventory'
  | 'dispensing'
  | 'summary'
  | 'billing'
  | 'super-admin'

export interface AppNavItem {
  id: AppNavId
  label: string
  hint: string
}

interface AppSidebarProps {
  collapsed: boolean
  onToggleCollapsed: () => void
  activeView: AppNavId
  onNavigate: (id: AppNavId) => void
  role: UserRole
  userName: string
  clinicName?: string
  subscription?: ClinicSubscription
  badges?: Partial<Record<AppNavId, number>>
}

function NavIcon({ id }: { id: AppNavId }) {
  const className = 'h-5 w-5 shrink-0'
  switch (id) {
    case 'queue':
      return <ClipboardList className={className} aria-hidden />
    case 'consultation':
      return <Stethoscope className={className} aria-hidden />
    case 'inventory':
      return <Package className={className} aria-hidden />
    case 'dispensing':
      return <Pill className={className} aria-hidden />
    case 'summary':
      return <LayoutDashboard className={className} aria-hidden />
    case 'billing':
      return <Wallet className={className} aria-hidden />
    case 'super-admin':
      return <Shield className={className} aria-hidden />
  }
}

function roleLabel(role: UserRole): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return 'Super Admin'
    case 'CLINIC_DOCTOR':
      return 'Doctor'
    case 'CLINIC_ASSISTANT':
      return 'Assistant'
  }
}

function subscriptionTone(status: ClinicSubscription['status']): string {
  switch (status) {
    case 'ACTIVE':
      return 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100'
    case 'TRIAL':
      return 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-100'
    case 'GRACE_PERIOD':
      return 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100'
    case 'EXPIRED':
      return 'border-red-200 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100'
    case 'SUSPENDED':
      return 'border-border bg-surface-muted text-ink-secondary'
  }
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'U'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
}

function NavButton({
  item,
  active,
  collapsed,
  badge,
  onNavigate,
}: {
  item: AppNavItem
  active: boolean
  collapsed: boolean
  badge?: number
  onNavigate: (id: AppNavId) => void
}) {
  const showBadge = typeof badge === 'number' && badge > 0

  return (
    <button
      type="button"
      title={collapsed ? `${item.label} — ${item.hint}` : item.hint}
      aria-current={active ? 'page' : undefined}
      onClick={() => onNavigate(item.id)}
      className={`group relative flex w-full items-center gap-3 rounded-xl text-left transition ${
        collapsed ? 'justify-center px-2 py-3' : 'px-3 py-2.5'
      } ${
        active
          ? 'bg-accent-soft text-accent shadow-sm'
          : 'text-ink-secondary hover:bg-surface hover:text-ink'
      }`}
    >
      {active ? (
        <span
          className="absolute top-1/2 left-0 h-7 w-1 -translate-y-1/2 rounded-r-full bg-accent"
          aria-hidden
        />
      ) : null}

      <span
        className={`relative inline-flex shrink-0 items-center justify-center ${
          active ? 'text-accent' : 'text-muted group-hover:text-ink'
        }`}
      >
        <NavIcon id={item.id} />
        {collapsed && showBadge ? (
          <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
            {badge > 99 ? '99+' : badge}
          </span>
        ) : null}
      </span>

      {!collapsed ? (
        <>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">
              {item.label}
            </span>
            <span
              className={`block truncate text-xs ${
                active ? 'text-accent/80' : 'text-muted'
              }`}
            >
              {item.hint}
            </span>
          </span>
          {showBadge ? (
            <span
              className={`rounded-lg px-2 py-0.5 text-xs font-semibold tabular-nums ${
                active
                  ? 'bg-accent text-white dark:text-gray-950'
                  : 'bg-surface-muted text-ink'
              }`}
            >
              {badge}
            </span>
          ) : null}
        </>
      ) : null}
    </button>
  )
}

export function AppSidebar({
  collapsed,
  onToggleCollapsed,
  activeView,
  onNavigate,
  role,
  userName,
  clinicName,
  subscription,
  badges,
}: AppSidebarProps) {
  const isSuperAdmin = role === 'SUPER_ADMIN'

  const clinicalItems: AppNavItem[] = [
    { id: 'queue', label: 'Queue & Patients', hint: 'Reception board' },
    { id: 'consultation', label: 'Consultation', hint: 'Chart & prescribe' },
    { id: 'dispensing', label: 'Dispensing', hint: 'Fill & bill' },
  ]

  const opsItems: AppNavItem[] = [
    { id: 'inventory', label: 'Inventory', hint: 'Stock & batches' },
    { id: 'summary', label: 'Summary', hint: 'Ops & export' },
    { id: 'billing', label: 'Billing', hint: 'Subscription' },
  ]

  const adminItems: AppNavItem[] = [
    { id: 'super-admin', label: 'Super Admin', hint: 'Platform console' },
  ]

  const workspaceLabel =
    clinicName ?? (isSuperAdmin ? 'Platform' : 'Clinic workspace')

  return (
    <aside
      className={`cp-no-print sticky top-0 flex h-svh shrink-0 flex-col border-r border-border bg-canvas transition-[width] duration-300 ease-in-out ${
        collapsed ? 'w-[4.5rem]' : 'w-72'
      }`}
      aria-label="Primary navigation"
    >
      <div
        className={`border-b border-border bg-surface ${collapsed ? 'p-3' : 'p-4'}`}
      >
        <div
          className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3'}`}
        >
          {collapsed ? (
            <BrandMark variant="icon" className="h-10 w-10 shrink-0" />
          ) : (
            <BrandMark variant="logo" className="h-11 w-full max-w-[14rem]" />
          )}
        </div>

        {!collapsed ? (
          <div className="mt-3 space-y-2">
            <div>
              <p className="truncate text-sm font-semibold text-ink">
                {workspaceLabel}
              </p>
              <p className="truncate text-xs text-muted">
                {roleLabel(role)} workspace
              </p>
            </div>
            {subscription ? (
              <p
                className={`rounded-xl border px-2.5 py-1.5 text-xs font-medium ${subscriptionTone(subscription.status)}`}
              >
                <span className="font-semibold">{subscription.status}</span>
                <span className="opacity-80"> · {subscription.plan.name}</span>
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto p-2.5">
        {isSuperAdmin ? (
          <div className="space-y-1">
            {!collapsed ? (
              <p className="px-3 pb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
                Platform
              </p>
            ) : null}
            {adminItems.map((item) => (
              <NavButton
                key={item.id}
                item={item}
                active={activeView === item.id}
                collapsed={collapsed}
                badge={badges?.[item.id]}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        ) : (
          <>
            <div className="space-y-1">
              {!collapsed ? (
                <p className="px-3 pb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
                  Clinical
                </p>
              ) : null}
              {clinicalItems.map((item) => (
                <NavButton
                  key={item.id}
                  item={item}
                  active={activeView === item.id}
                  collapsed={collapsed}
                  badge={badges?.[item.id]}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
            <div className="space-y-1">
              {!collapsed ? (
                <p className="px-3 pb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
                  Operations
                </p>
              ) : null}
              {opsItems.map((item) => (
                <NavButton
                  key={item.id}
                  item={item}
                  active={activeView === item.id}
                  collapsed={collapsed}
                  badge={badges?.[item.id]}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          </>
        )}
      </nav>

      <div className="border-t border-border bg-surface p-2.5">
        {!collapsed ? (
          <div className="mb-2 flex items-center gap-2.5 rounded-xl border border-border bg-canvas px-2.5 py-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-xs font-bold text-accent">
              {initials(userName)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">
                {userName}
              </p>
              <p className="truncate text-xs text-muted">{roleLabel(role)}</p>
            </div>
          </div>
        ) : (
          <div className="mb-2 flex justify-center">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-xs font-bold text-accent"
              title={`${userName} · ${roleLabel(role)}`}
            >
              {initials(userName)}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={onToggleCollapsed}
          className="cp-btn w-full"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <>
              <PanelLeftClose className="h-4 w-4" />
              <span>Collapse</span>
            </>
          )}
        </button>
      </div>
    </aside>
  )
}

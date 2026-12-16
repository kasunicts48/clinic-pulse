import {
  ChevronsLeftRight,
  ClipboardList,
  ClipboardPlus,
  LayoutDashboard,
  Package,
  Pill,
  Shield,
  Stethoscope,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react'
import {
  isAssistantEffectiveRole,
  useRolePreview,
} from '../../hooks/useRolePreview'
import type { UserRole } from '../../types/clinic'
import { userRoleLabel } from '../../utils/displayLabels'
import { BrandMark } from './BrandMark'

export type AppNavId =
  | 'queue'
  | 'patients'
  | 'consultation'
  | 'templates'
  | 'inventory'
  | 'dispensing'
  | 'staff'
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
  badges?: Partial<Record<AppNavId, number>>
}

function NavIcon({ id }: { id: AppNavId }) {
  const className = 'h-4 w-4 shrink-0'
  switch (id) {
    case 'queue':
      return <ClipboardList className={className} aria-hidden />
    case 'patients':
      return <Users className={className} aria-hidden />
    case 'consultation':
      return <Stethoscope className={className} aria-hidden />
    case 'templates':
      return <ClipboardPlus className={className} aria-hidden />
    case 'inventory':
      return <Package className={className} aria-hidden />
    case 'dispensing':
      return <Pill className={className} aria-hidden />
    case 'staff':
      return <UserCog className={className} aria-hidden />
    case 'summary':
      return <LayoutDashboard className={className} aria-hidden />
    case 'billing':
      return <Wallet className={className} aria-hidden />
    case 'super-admin':
      return <Shield className={className} aria-hidden />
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
      className={`group flex w-full cursor-pointer items-center gap-2.5 rounded-xl text-left transition duration-200 active:scale-[0.98] ${
        collapsed ? 'justify-center px-2 py-2.5' : 'px-2.5 py-2'
      } ${
        active
          ? 'bg-accent text-white shadow-sm dark:text-slate-950'
          : 'text-ink-secondary hover:bg-surface-muted/70 hover:text-ink'
      }`}
    >
      <span
        className={`relative inline-flex shrink-0 items-center justify-center ${
          active ? 'text-white dark:text-slate-950' : 'text-muted group-hover:text-ink'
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
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">
            {item.label}
          </span>
          {showBadge ? (
            <span
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                active
                  ? 'bg-white/20 text-white dark:bg-slate-950/15 dark:text-slate-950'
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
  badges,
}: AppSidebarProps) {
  const { effectiveRole } = useRolePreview()
  const isSuperAdmin = role === 'SUPER_ADMIN'
  // Consultation + Templates are doctor-level UI (assistants / assistant preview cannot open them).
  const canSeeConsultation = !isAssistantEffectiveRole(effectiveRole)
  const canSeeTemplates = canSeeConsultation
  const canSeeStaff = canSeeConsultation

  const clinicalItems: AppNavItem[] = [
    { id: 'queue', label: 'Queue', hint: 'Reception board' },
    { id: 'patients', label: 'Patients', hint: 'Directory & profiles' },
    ...(canSeeConsultation
      ? ([
          {
            id: 'consultation',
            label: 'Consultation',
            hint: 'Chart & prescribe',
          },
        ] as const)
      : []),
    { id: 'dispensing', label: 'Dispensing', hint: 'Fill & bill' },
  ]

  const opsItems: AppNavItem[] = [
    { id: 'inventory', label: 'Inventory', hint: 'Stock & batches' },
    ...(canSeeTemplates
      ? ([
          {
            id: 'templates',
            label: 'Quick prescriptions',
            hint: 'Template workshop',
          },
        ] as const)
      : []),
    ...(canSeeStaff
      ? ([
          {
            id: 'staff',
            label: 'Staff',
            hint: 'Assistants & access',
          },
        ] as const)
      : []),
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
      className={`cp-no-print relative sticky top-2 m-2 mb-2 flex h-[calc(100svh-1rem)] shrink-0 flex-col rounded-lg border border-border bg-surface transition-[width] duration-300 ease-in-out sm:m-2.5 sm:mb-2.5 ${
        collapsed ? 'w-[4.5rem]' : 'w-60'
      }`}
      style={{ boxShadow: 'var(--shadow-card)' }}
      aria-label="Primary navigation"
    >
      <div
        className={`relative border-b border-border ${collapsed ? 'px-2 py-3' : 'px-3 py-3'}`}
      >
        <div
          className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2'}`}
        >
          {collapsed ? (
            <BrandMark variant="icon" className="h-8 w-8 shrink-0" />
          ) : (
            <BrandMark variant="logo" className="h-8 w-full max-w-[10.5rem]" />
          )}
        </div>

        {!collapsed ? (
          <div className="mt-2.5 space-y-1.5">
            <div>
              <p className="truncate text-sm font-semibold text-ink">
                {workspaceLabel}
              </p>
              <p className="truncate text-[11px] text-muted">
                {userRoleLabel(role)} workspace
              </p>
            </div>
          </div>
        ) : null}

        <button
          type="button"
          onClick={onToggleCollapsed}
          className="absolute right-0 bottom-0 z-30 flex h-7 w-7 translate-x-1/2 translate-y-1/2 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface text-muted shadow-sm transition duration-200 hover:border-border-strong hover:bg-surface-muted hover:text-ink active:scale-95"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <ChevronsLeftRight className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto p-2">
        {isSuperAdmin ? (
          <div className="space-y-0.5">
            {!collapsed ? (
              <p className="px-2.5 pb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">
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
            <div className="space-y-0.5">
              {!collapsed ? (
                <p className="px-2.5 pb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">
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
            <div className="space-y-0.5">
              {!collapsed ? (
                <p className="px-2.5 pb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">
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

      <div className="border-t border-border p-2">
        {!collapsed ? (
          <div className="flex items-center gap-2 rounded-xl bg-surface-muted/70 px-2 py-1.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-[10px] font-bold text-ink ring-1 ring-border">
              {initials(userName)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-ink">
                {userName}
              </p>
              <p className="truncate text-[11px] text-muted">
                {userRoleLabel(role)}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex justify-center">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-muted text-[10px] font-bold text-ink ring-1 ring-border"
              title={`${userName} · ${userRoleLabel(role)}`}
            >
              {initials(userName)}
            </span>
          </div>
        )}
      </div>
    </aside>
  )
}

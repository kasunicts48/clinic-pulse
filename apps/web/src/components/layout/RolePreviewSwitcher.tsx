import { Eye, Stethoscope, UserRound } from 'lucide-react'
import {
  isAssistantEffectiveRole,
  useRolePreview,
  type RolePreview,
} from '../../hooks/useRolePreview'
import { userRoleLabel } from '../../utils/displayLabels'

/**
 * Doctor ↔ Assistant UI preview control.
 * Visible only for real CLINIC_DOCTOR / SUPER_ADMIN; does not alter JWT auth.
 */
export function RolePreviewSwitcher() {
  const {
    canPreviewRoles,
    effectiveRole,
    previewRole,
    sessionRole,
    setPreviewRole,
  } = useRolePreview()

  if (!canPreviewRoles || !sessionRole) return null

  const selected: RolePreview =
    previewRole ??
    (sessionRole === 'CLINIC_ASSISTANT' ? 'CLINIC_ASSISTANT' : 'CLINIC_DOCTOR')

  const viewingAsAssistant = isAssistantEffectiveRole(effectiveRole)

  return (
    <div className="flex flex-wrap items-center gap-2">
      {viewingAsAssistant ? (
        <span
          className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-100 px-2.5 py-1.5 text-[11px] font-semibold text-amber-950 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100 sm:text-xs"
          role="status"
          title={`UI preview only — API still authorized as ${userRoleLabel(sessionRole)}`}
        >
          <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Viewing as Assistant
        </span>
      ) : null}

      <div
        className="inline-flex rounded-xl border border-border bg-surface-muted/60 p-0.5"
        role="group"
        aria-label="Preview clinic role"
      >
        <button
          type="button"
          onClick={() => setPreviewRole('CLINIC_DOCTOR')}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition duration-200 active:scale-[0.98] sm:text-xs ${
            selected === 'CLINIC_DOCTOR'
              ? 'bg-accent text-white dark:text-slate-950'
              : 'text-muted hover:bg-surface hover:text-ink'
          }`}
          aria-pressed={selected === 'CLINIC_DOCTOR'}
          title="Preview Doctor UI (API auth unchanged)"
        >
          <Stethoscope className="h-3.5 w-3.5" aria-hidden />
          Doctor
        </button>
        <button
          type="button"
          onClick={() => setPreviewRole('CLINIC_ASSISTANT')}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition duration-200 active:scale-[0.98] sm:text-xs ${
            selected === 'CLINIC_ASSISTANT'
              ? 'bg-amber-600 text-white'
              : 'text-muted hover:bg-surface hover:text-ink'
          }`}
          aria-pressed={selected === 'CLINIC_ASSISTANT'}
          title="Preview Assistant UI (API auth unchanged)"
        >
          <UserRound className="h-3.5 w-3.5" aria-hidden />
          Assistant
        </button>
      </div>
    </div>
  )
}

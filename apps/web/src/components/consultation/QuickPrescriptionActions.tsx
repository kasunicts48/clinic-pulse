import { ClipboardList, RotateCcw } from 'lucide-react'
import type { PrescriptionTemplate } from '../../types/clinic'

export interface QuickPrescriptionActionsProps {
  templates: PrescriptionTemplate[]
  canRepeatLast: boolean
  lastVisitDate?: string | null
  isLoadingTemplates?: boolean
  isApplying?: boolean
  onApplyTemplate: (template: PrescriptionTemplate) => void
  onRepeatLast: () => void
}

export function QuickPrescriptionActions({
  templates,
  canRepeatLast,
  lastVisitDate = null,
  isLoadingTemplates = false,
  isApplying = false,
  onApplyTemplate,
  onRepeatLast,
}: QuickPrescriptionActionsProps) {
  return (
    <section
      className="cp-card px-4 py-3"
      aria-label="Quick prescription actions"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">Quick add</h2>
          <p className="text-xs text-muted">
            Templates & last visit — one click, then review lines below
          </p>
        </div>
        <button
          type="button"
          disabled={!canRepeatLast || isApplying}
          onClick={onRepeatLast}
          className="cp-btn-primary"
          title={
            canRepeatLast
              ? lastVisitDate
                ? `Repeat medicines from ${lastVisitDate}`
                : 'Repeat last prescription'
              : 'No prior prescription on file'
          }
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          {lastVisitDate ? `Repeat (${lastVisitDate})` : 'Repeat last'}
        </button>
      </div>

      {isLoadingTemplates ? (
        <p className="mt-2 text-sm text-muted">Loading templates…</p>
      ) : (
        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
          {templates.map((template) => (
            <button
              key={template.id}
              type="button"
              disabled={isApplying}
              onClick={() => onApplyTemplate(template)}
              className="cp-chip shrink-0"
              title={template.defaultDiagnosis || template.conditionTag}
            >
              <ClipboardList className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              {template.name}
            </button>
          ))}
          {templates.length === 0 ? (
            <p className="text-sm text-muted">No templates for this clinic.</p>
          ) : null}
        </div>
      )}
    </section>
  )
}

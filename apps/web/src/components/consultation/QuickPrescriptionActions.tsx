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
      className="rounded-lg border border-border bg-surface px-4 py-3 shadow-sm"
      aria-label="Quick prescription actions"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-ink">
            Quick prescription
          </h2>
          <p className="text-sm text-muted">
            One-click templates populate diagnosis and medicines for review.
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
          Repeat last prescription
        </button>
      </div>

      {isLoadingTemplates ? (
        <p className="mt-3 text-sm text-muted">Loading templates…</p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {templates.map((template) => (
            <button
              key={template.id}
              type="button"
              disabled={isApplying}
              onClick={() => onApplyTemplate(template)}
              className="cp-btn"
            >
              <ClipboardList className="h-4 w-4 text-muted" aria-hidden="true" />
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

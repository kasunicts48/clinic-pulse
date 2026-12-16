import { ClipboardList, FolderCog, RotateCcw, Save } from 'lucide-react'
import type { PrescriptionTemplate } from '../../types/clinic'
import { describeTemplateSummary } from '../../utils/prescriptionTemplates'
import { SkeletonList } from '../ui/Skeleton'

export interface QuickPrescriptionActionsProps {
  templates: PrescriptionTemplate[]
  canRepeatLast: boolean
  isLoadingTemplates?: boolean
  isApplying?: boolean
  /** Real doctor/admin may save & manage clinic templates. */
  canManageTemplates?: boolean
  canSaveCurrent?: boolean
  currentItemCount?: number
  onApplyTemplate: (template: PrescriptionTemplate) => void
  onRepeatLast: () => void
  onSaveCurrent?: () => void
  onManageTemplates?: () => void
}

export function QuickPrescriptionActions({
  templates,
  canRepeatLast,
  isLoadingTemplates = false,
  isApplying = false,
  canManageTemplates = false,
  canSaveCurrent = false,
  currentItemCount = 0,
  onApplyTemplate,
  onRepeatLast,
  onSaveCurrent,
  onManageTemplates,
}: QuickPrescriptionActionsProps) {
  return (
    <section
      className="cp-card cp-section-chrome"
      aria-label="Quick prescriptions"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">
            Quick prescriptions
          </h2>
          <p className="text-xs text-muted">
            Multi-medicine templates for this clinic — separate from
            single-medicine quick-add chips below
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {canManageTemplates ? (
            <button
              type="button"
              className="cp-btn"
              disabled={isApplying}
              onClick={onManageTemplates}
            >
              <FolderCog className="h-4 w-4" aria-hidden="true" />
              Manage
            </button>
          ) : null}
          {canManageTemplates ? (
            <button
              type="button"
              className="cp-btn"
              disabled={isApplying || !canSaveCurrent || currentItemCount < 1}
              title={
                currentItemCount < 1
                  ? 'Add medicines to the chart before saving a template'
                  : 'Save current prescription lines as a quick prescription'
              }
              onClick={onSaveCurrent}
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              Save current
            </button>
          ) : null}
          <button
            type="button"
            disabled={!canRepeatLast || isApplying}
            onClick={onRepeatLast}
            className="cp-btn-primary"
            title={
              canRepeatLast
                ? 'Preview past prescriptions and choose which medicines to add'
                : 'No past prescriptions on file for this patient'
            }
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Repeat prescription
          </button>
        </div>
      </div>

      {isLoadingTemplates ? (
        <div className="mt-2 rounded-md border border-border">
          <SkeletonList rows={3} label="Loading quick prescriptions" />
        </div>
      ) : (
        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
          {templates.map((template) => (
            <button
              key={template.id}
              type="button"
              disabled={isApplying}
              onClick={() => onApplyTemplate(template)}
              className="cp-chip shrink-0"
              title={`${describeTemplateSummary(template)}${
                template.defaultDiagnosis
                  ? ` · ${template.defaultDiagnosis}`
                  : ''
              }`}
            >
              <ClipboardList
                className="h-3.5 w-3.5 text-muted"
                aria-hidden="true"
              />
              {template.name}
              <span className="tabular-nums text-muted">
                · {template.items.length}
              </span>
            </button>
          ))}
          {templates.length === 0 ? (
            <p className="text-sm text-muted">
              No quick prescriptions yet
              {canManageTemplates
                ? ' — open Manage to create, or Save current from this chart.'
                : '.'}
            </p>
          ) : null}
        </div>
      )}
    </section>
  )
}

import { useEffect, useId, useMemo, useState, type FormEvent } from 'react'
import {
  QUICK_PRESCRIPTION_NAME_CHIPS,
  suggestTemplateName,
  summarizeMedicineLines,
} from '../../utils/prescriptionTemplates'
import { StatusBanner } from '../ui/StatusBanner'

export interface SaveQuickPrescriptionModalProps {
  open: boolean
  itemCount: number
  medicineNames?: string[]
  chartDiagnosis?: string
  isSubmitting?: boolean
  errorMessage?: string | null
  onClose: () => void
  onSave: (input: {
    name: string
    conditionTag: string
    defaultDiagnosis: string
  }) => void
}

export function SaveQuickPrescriptionModal({
  open,
  itemCount,
  medicineNames = [],
  chartDiagnosis = '',
  isSubmitting = false,
  errorMessage = null,
  onClose,
  onSave,
}: SaveQuickPrescriptionModalProps) {
  const titleId = useId()
  const suggestedName = useMemo(
    () =>
      suggestTemplateName({
        diagnosis: chartDiagnosis,
        medicineNames,
      }),
    [chartDiagnosis, medicineNames],
  )
  const medicineSummary = useMemo(
    () => summarizeMedicineLines(medicineNames),
    [medicineNames],
  )

  const [name, setName] = useState('')
  const [diagnosis, setDiagnosis] = useState('')

  useEffect(() => {
    if (!open) {
      return
    }
    setName(suggestedName)
    setDiagnosis(chartDiagnosis.trim())
  }, [open, suggestedName, chartDiagnosis])

  useEffect(() => {
    if (!open) {
      return
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, isSubmitting, onClose])

  if (!open) {
    return null
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const trimmedName = name.trim()
    const trimmedDiagnosis = diagnosis.trim() || trimmedName
    if (trimmedName.length < 2 || itemCount < 1) {
      return
    }
    onSave({
      name: trimmedName,
      // API still requires a tag; UI no longer collects one.
      conditionTag: 'General',
      defaultDiagnosis: trimmedDiagnosis,
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label="Close save quick prescription dialog"
        disabled={isSubmitting}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-xl"
      >
        <h2 id={titleId} className="text-base font-semibold text-ink">
          Save as quick prescription
        </h2>
        <p className="mt-1 text-sm text-muted">
          Saves the current {itemCount} medicine line
          {itemCount === 1 ? '' : 's'} as a reusable pack for this clinic.
        </p>
        {medicineSummary ? (
          <p className="mt-2 rounded-xl border border-border bg-canvas px-3 py-2 text-xs text-ink-secondary">
            Will save: {medicineSummary}
          </p>
        ) : null}

        <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
          <div>
            <label className="cp-label" htmlFor="quick-rx-name">
              Template name
            </label>
            <input
              id="quick-rx-name"
              required
              minLength={2}
              value={name}
              disabled={isSubmitting}
              onChange={(event) => setName(event.target.value)}
              className="cp-input mt-1"
              placeholder="e.g. URTI pack"
              autoFocus
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_PRESCRIPTION_NAME_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={isSubmitting}
                  className="cp-chip"
                  onClick={() => {
                    setName(chip)
                    setDiagnosis(chip.replace(/\s+pack$/i, '').trim())
                  }}
                >
                  {chip}
                </button>
              ))}
              {chartDiagnosis.trim() ? (
                <button
                  type="button"
                  disabled={isSubmitting}
                  className="cp-chip"
                  onClick={() => {
                    setName(chartDiagnosis.trim())
                    setDiagnosis(chartDiagnosis.trim())
                  }}
                >
                  Use chart diagnosis
                </button>
              ) : null}
              {medicineNames.length > 0 ? (
                <button
                  type="button"
                  disabled={isSubmitting}
                  className="cp-chip"
                  onClick={() => {
                    const packName = suggestTemplateName({
                      medicineNames,
                    })
                    setName(packName)
                    setDiagnosis(packName)
                  }}
                >
                  Use medicine names
                </button>
              ) : null}
            </div>
          </div>

          <label className="cp-label" htmlFor="quick-rx-diagnosis">
            Default diagnosis
            <span className="font-normal text-muted"> (optional)</span>
            <input
              id="quick-rx-diagnosis"
              value={diagnosis}
              disabled={isSubmitting}
              onChange={(event) => setDiagnosis(event.target.value)}
              className="cp-input mt-1"
              placeholder="Filled on apply only if chart diagnosis is empty"
            />
          </label>
          {chartDiagnosis.trim() &&
          diagnosis.trim() !== chartDiagnosis.trim() ? (
            <button
              type="button"
              className="text-xs font-medium text-accent hover:underline"
              disabled={isSubmitting}
              onClick={() => setDiagnosis(chartDiagnosis.trim())}
            >
              Fill from chart diagnosis
            </button>
          ) : null}

          {errorMessage ? (
            <StatusBanner message={errorMessage} tone="error" />
          ) : null}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              className="cp-btn"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cp-btn-primary"
              disabled={isSubmitting || itemCount < 1 || name.trim().length < 2}
            >
              {isSubmitting ? 'Saving…' : 'Save template'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

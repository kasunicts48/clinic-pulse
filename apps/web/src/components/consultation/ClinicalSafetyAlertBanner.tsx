import { AlertTriangle, ShieldAlert } from 'lucide-react'
import type { ClinicalSafetyAlert } from '../../utils/clinicalSafety'
import { requiresClinicalSafetyAcknowledgment } from '../../utils/clinicalSafety'

export interface ClinicalSafetyAlertBannerProps {
  alerts: ClinicalSafetyAlert[]
  acknowledged: boolean
  onAcknowledgedChange: (acknowledged: boolean) => void
  acknowledgeLabel?: string
}

function severityStyles(severity: ClinicalSafetyAlert['severity']): string {
  switch (severity) {
    case 'allergy':
      return 'border-red-700 bg-red-600 text-white'
    case 'condition':
      return 'border-orange-700 bg-orange-500 text-white'
    case 'caution':
      return 'border-amber-600 bg-amber-400 text-amber-950'
  }
}

function severityTitle(severity: ClinicalSafetyAlert['severity']): string {
  switch (severity) {
    case 'allergy':
      return 'ALLERGY CONFLICT'
    case 'condition':
      return 'CONDITION CONFLICT'
    case 'caution':
      return 'CLINICAL CAUTION'
  }
}

export function ClinicalSafetyAlertBanner({
  alerts,
  acknowledged,
  onAcknowledgedChange,
  acknowledgeLabel = 'I have reviewed these warnings and still want to finalize',
}: ClinicalSafetyAlertBannerProps) {
  if (alerts.length === 0) {
    return null
  }

  const mustAcknowledge = requiresClinicalSafetyAcknowledgment(alerts)

  return (
    <section
      className="space-y-3 rounded-xl border-2 border-red-700 bg-danger-soft p-3 shadow-sm dark:border-red-500"
      role="alert"
      aria-live="assertive"
      aria-label="Clinical safety alerts"
    >
      <div className="flex items-start gap-2">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-bold tracking-wide text-danger uppercase">
            Clinical safety alerts ({alerts.length})
          </h2>
          <p className="text-xs text-danger/90">
            High-risk matches against allergies / chronic conditions. Review before
            finalizing.
          </p>
        </div>
      </div>

      <ul className="space-y-2">
        {alerts.map((alert) => (
          <li
            key={alert.id}
            className={`rounded-md border-2 px-3 py-2 ${severityStyles(alert.severity)}`}
          >
            <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide uppercase">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              {severityTitle(alert.severity)}
            </p>
            <p className="mt-1 text-sm font-semibold">
              Matched {alert.factorType === 'allergy' ? 'allergy' : 'condition'}:{' '}
              <span className="underline decoration-2 underline-offset-2">
                {alert.matchedPatientFactor}
              </span>
            </p>
            <p className="mt-1 text-sm">
              Affected drug{alert.drugNames.length > 1 ? 's' : ''}:{' '}
              <strong>{alert.drugNames.join(', ')}</strong>
            </p>
            <p className="mt-1 text-xs opacity-95">{alert.reason}</p>
          </li>
        ))}
      </ul>

      {mustAcknowledge ? (
        <label className="flex cursor-pointer items-start gap-2 rounded-md border border-red-400 bg-surface px-3 py-2 text-sm text-red-950">
          <input
            type="checkbox"
            className="mt-1 accent-red-700"
            checked={acknowledged}
            onChange={(event) => onAcknowledgedChange(event.target.checked)}
          />
          <span>
            <span className="font-semibold">{acknowledgeLabel}</span>
            {!acknowledged ? (
              <span className="mt-0.5 block text-xs text-red-700">
                Acknowledgment required before finalizing this consultation.
              </span>
            ) : null}
          </span>
        </label>
      ) : null}
    </section>
  )
}

export function canFinalizeWithClinicalSafety(
  alerts: ClinicalSafetyAlert[],
  acknowledged: boolean,
): boolean {
  if (!requiresClinicalSafetyAcknowledgment(alerts)) {
    return true
  }
  return acknowledged
}

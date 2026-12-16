import { Pencil, Printer, UserPlus } from 'lucide-react'
import type {
  BillRecord,
  Patient,
  QueueEntry,
  VisitRecord,
} from '../../types/clinic'
import {
  paymentModeLabel,
  paymentStatusLabel,
  queueStatusLabel,
  visitTypeLabel,
} from '../../utils/displayLabels'
import { formatLkr } from '../../utils/inventoryStock'

export interface PatientProfilePanelProps {
  patient: Patient
  todayQueueEntry: QueueEntry | null
  recentBills: BillRecord[]
  hideRevenue: boolean
  isArchiveBusy?: boolean
  onAddToQueue: () => void
  onEditPatient: () => void
  onPrint: () => void
  onArchivePatient?: () => void
  onRestorePatient?: () => void
}

function genderLabel(gender: Patient['gender']): string {
  switch (gender) {
    case 'MALE':
      return 'Male'
    case 'FEMALE':
      return 'Female'
    case 'OTHER':
      return 'Other'
  }
}

function visitHeadline(visit: VisitRecord): string {
  const dx = visit.diagnosis.trim()
  const cc = visit.chiefComplaint.trim()
  if (dx && cc) {
    return `${dx} · ${cc}`
  }
  return dx || cc || 'Visit recorded'
}

export function PatientProfilePanel({
  patient,
  todayQueueEntry,
  recentBills,
  hideRevenue,
  isArchiveBusy = false,
  onAddToQueue,
  onEditPatient,
  onPrint,
  onArchivePatient,
  onRestorePatient,
}: PatientProfilePanelProps) {
  const visits = [...patient.visitHistory].sort((a, b) =>
    b.visitDate.localeCompare(a.visitDate),
  )
  const inQueueToday =
    todayQueueEntry !== null &&
    todayQueueEntry.status !== 'COMPLETED' &&
    todayQueueEntry.status !== 'CANCELLED'
  const isActive = patient.isActive !== false

  return (
    <div className="space-y-4" id="patient-profile-print">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-ink">{patient.fullName}</h2>
          <p className="mt-0.5 text-sm text-muted">
            {patient.clinicPatientCode}
            {patient.nic ? ` · NIC ${patient.nic}` : ''}
            {` · ${genderLabel(patient.gender)} · ${patient.age}y`}
            {!isActive ? ' · Archived' : ''}
          </p>
          <p className="mt-1 text-sm text-ink-secondary">
            {patient.phone}
            {patient.address ? ` · ${patient.address}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 cp-no-print">
          <button
            type="button"
            className="cp-btn-primary"
            disabled={inQueueToday || !isActive}
            title={
              !isActive
                ? 'Restore this patient before adding to queue'
                : inQueueToday
                  ? `Already in today’s queue (${todayQueueEntry.tokenNumber})`
                  : 'Add to today’s queue'
            }
            onClick={onAddToQueue}
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            {inQueueToday ? 'In queue' : 'Add to queue'}
          </button>
          <button
            type="button"
            className="cp-btn"
            disabled={!isActive}
            onClick={onEditPatient}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit patient
          </button>
          <button type="button" className="cp-btn" onClick={onPrint}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print
          </button>
          {isActive && onArchivePatient ? (
            <button
              type="button"
              className="cp-btn-danger"
              disabled={isArchiveBusy || inQueueToday}
              title={
                inQueueToday
                  ? 'Cancel or complete today’s queue visit before archiving'
                  : 'Archive patient (keeps history)'
              }
              onClick={onArchivePatient}
            >
              Archive
            </button>
          ) : null}
          {!isActive && onRestorePatient ? (
            <button
              type="button"
              className="cp-btn-primary"
              disabled={isArchiveBusy}
              onClick={onRestorePatient}
            >
              Restore
            </button>
          ) : null}
        </div>
      </div>

      {patient.allergies.length > 0 || patient.chronicConditions.length > 0 ? (
        <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 dark:border-red-900/60 dark:bg-red-950/30">
          {patient.allergies.length > 0 ? (
            <p className="text-sm text-red-800 dark:text-red-100">
              <span className="font-semibold">Allergies:</span>{' '}
              {patient.allergies.join(', ')}
            </p>
          ) : null}
          {patient.chronicConditions.length > 0 ? (
            <p className="text-sm text-red-800 dark:text-red-100">
              <span className="font-semibold">Chronic:</span>{' '}
              {patient.chronicConditions.join(', ')}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-canvas px-3 py-2.5 text-sm text-muted">
          No allergies or chronic conditions recorded.
        </div>
      )}

      {todayQueueEntry ? (
        <section className="rounded-xl border border-border bg-surface px-3 py-2.5">
          <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">
            Today’s queue
          </h3>
          <p className="mt-1 text-sm text-ink">
            {todayQueueEntry.tokenNumber} ·{' '}
            {queueStatusLabel(todayQueueEntry.status)} ·{' '}
            {visitTypeLabel(todayQueueEntry.visitType)}
          </p>
        </section>
      ) : null}

      <section>
        <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">
          Visit history
        </h3>
        {visits.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No visits on file yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
            {visits.slice(0, 12).map((visit) => (
              <li key={visit.id} className="px-3 py-2.5">
                <p className="text-sm font-medium text-ink">
                  {visit.visitDate} · {visitHeadline(visit)}
                </p>
                {visit.prescriptionsSummary.length > 0 ? (
                  <p className="mt-0.5 text-xs text-muted">
                    Rx: {visit.prescriptionsSummary.join(', ')}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="cp-no-print">
        <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">
          Recent bills
        </h3>
        {recentBills.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No bills linked yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
            {recentBills.map((bill) => (
              <li
                key={bill.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
              >
                <div>
                  <p className="text-sm font-medium text-ink">
                    {new Date(bill.createdAt).toLocaleString()}
                  </p>
                  <p className="text-xs text-muted">
                    {paymentStatusLabel(bill.paymentStatus)} ·{' '}
                    {paymentModeLabel(bill.paymentMode)}
                  </p>
                </div>
                <p className="text-sm font-semibold tabular-nums text-ink">
                  {hideRevenue ? '••••••' : formatLkr(bill.totalAmount)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { KpiCard } from '../components/layout/KpiCard'
import { StatusBanner, type StatusTone } from '../components/ui/StatusBanner'
import { useAuth } from '../hooks/useAuth'
import { useConfirm } from '../hooks/useConfirm'
import { getActiveTenantId } from '../services/authService'
import {
  downloadTenantExport,
  exportTenantData,
  getClinicProfile,
  getClinicStaffSettings,
  getClinicSummary,
  listAuditLogs,
  updateClinicStaffSettings,
} from '../services/clinicService'
import type {
  ClinicSummaryPeriod,
  TenantExportFormat,
  UserRole,
} from '../types/clinic'
import {
  auditActionLabel,
  entityTypeLabel,
  userRoleLabel,
} from '../utils/displayLabels'
import { formatLkr } from '../utils/inventoryStock'
import { toUserFacingMessage } from '../utils/userFacingError'

type SummaryRole = Extract<UserRole, 'CLINIC_DOCTOR' | 'CLINIC_ASSISTANT'>

const PERIODS: { id: ClinicSummaryPeriod; label: string }[] = [
  { id: 'DAILY', label: 'Daily' },
  { id: 'WEEKLY', label: 'Weekly' },
  { id: 'MONTHLY', label: 'Monthly' },
]

function MaskedRevenue({
  hidden,
  value,
}: {
  hidden: boolean
  value: string
}) {
  if (hidden) {
    return (
      <span
        className="font-semibold tracking-widest text-muted"
        title="Restricted"
      >
        ••••••
      </span>
    )
  }
  return <span className="font-semibold tabular-nums">{value}</span>
}

export function ClinicSummaryPage() {
  const confirm = useConfirm()
  const { session } = useAuth()
  const queryClient = useQueryClient()
  const TENANT_ID = getActiveTenantId()
  const sessionRole = session?.user.role
  const canManageStaffSettings =
    sessionRole === 'CLINIC_DOCTOR' || sessionRole === 'SUPER_ADMIN'
  const [period, setPeriod] = useState<ClinicSummaryPeriod>('DAILY')
  const [activeRole, setActiveRole] = useState<SummaryRole>(() =>
    sessionRole === 'CLINIC_ASSISTANT' ? 'CLINIC_ASSISTANT' : 'CLINIC_DOCTOR',
  )
  const [exportMessage, setExportMessage] = useState('')
  const [exportTone, setExportTone] = useState<StatusTone>('neutral')
  const showRestrictAssistantRevenueToggle =
    canManageStaffSettings && activeRole === 'CLINIC_DOCTOR'

  const clinicQuery = useQuery({
    queryKey: ['clinic', TENANT_ID],
    queryFn: () => getClinicProfile(TENANT_ID),
  })

  const settingsQuery = useQuery({
    queryKey: ['clinic-staff-settings', TENANT_ID],
    queryFn: () => getClinicStaffSettings(TENANT_ID),
  })

  const summaryQuery = useQuery({
    queryKey: ['clinic-summary', TENANT_ID, period],
    queryFn: () => getClinicSummary(TENANT_ID, period),
  })

  const auditQuery = useQuery({
    queryKey: ['audit-logs', TENANT_ID],
    queryFn: () => listAuditLogs(TENANT_ID, 12),
    enabled: activeRole === 'CLINIC_DOCTOR',
  })

  const settingsMutation = useMutation({
    mutationFn: (restrictAssistantRevenue: boolean) =>
      updateClinicStaffSettings(TENANT_ID, { restrictAssistantRevenue }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['clinic-staff-settings', TENANT_ID],
      })
      setExportMessage('Staff settings updated.')
      setExportTone('success')
    },
    onError: (error: unknown) => {
      setExportMessage(
        toUserFacingMessage(error, "Couldn't update staff settings."),
      )
      setExportTone('error')
    },
  })

  const exportMutation = useMutation({
    mutationFn: (format: TenantExportFormat) =>
      exportTenantData(TENANT_ID, format),
    onSuccess: async (file, format) => {
      downloadTenantExport(file)
      if (format === 'html') {
        const url = URL.createObjectURL(file.blob)
        window.open(url, '_blank', 'noopener,noreferrer')
        setTimeout(() => URL.revokeObjectURL(url), 30_000)
      }
      setExportMessage(
        `Exported ${file.filename} (PDPA ownership package). Audit log updated.`,
      )
      setExportTone('success')
      await queryClient.invalidateQueries({
        queryKey: ['audit-logs', TENANT_ID],
      })
    },
    onError: (error: unknown) => {
      setExportMessage(
        toUserFacingMessage(error, "Couldn't export clinic data."),
      )
      setExportTone('error')
    },
  })

  const summary = summaryQuery.data
  const restrictAssistantRevenue =
    settingsQuery.data?.restrictAssistantRevenue ?? true

  const hideRevenue = useMemo(
    () =>
      activeRole === 'CLINIC_ASSISTANT' && restrictAssistantRevenue === true,
    [activeRole, restrictAssistantRevenue],
  )

  return (
    <div className="cp-page">
      <div className="cp-card flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-lg font-bold tracking-tight text-ink">
            {clinicQuery.data?.name ?? 'Clinic'}
          </p>
          <p className="cp-section-sub mt-1">
            Patients, revenue, stock risk, top Rx
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {showRestrictAssistantRevenueToggle ? (
            <label className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-ink-secondary">
              <input
                type="checkbox"
                className="accent-accent"
                checked={restrictAssistantRevenue}
                disabled={settingsMutation.isPending}
                onChange={(event) =>
                  settingsMutation.mutate(event.target.checked)
                }
              />
              Restrict assistant revenue
            </label>
          ) : null}
          <div
            className="inline-flex rounded-2xl border border-border bg-surface-muted/60 p-1"
            role="group"
            aria-label="Active role"
          >
            <button
              type="button"
              onClick={() => setActiveRole('CLINIC_DOCTOR')}
              className={`cursor-pointer rounded-xl px-3.5 py-2.5 text-sm font-semibold transition duration-200 active:scale-[0.98] ${
                activeRole === 'CLINIC_DOCTOR'
                  ? 'bg-accent text-white dark:text-slate-950'
                  : 'text-muted hover:bg-surface hover:text-ink'
              }`}
            >
              Doctor
            </button>
            <button
              type="button"
              onClick={() => setActiveRole('CLINIC_ASSISTANT')}
              className={`cursor-pointer rounded-xl px-3.5 py-2.5 text-sm font-semibold transition duration-200 active:scale-[0.98] ${
                activeRole === 'CLINIC_ASSISTANT'
                  ? 'bg-amber-600 text-white'
                  : 'text-muted hover:bg-surface hover:text-ink'
              }`}
            >
              Assistant
            </button>
          </div>
        </div>
      </div>

      {hideRevenue ? (
        <p
          className="rounded-2xl border border-amber-300 bg-warning-soft px-4 py-2.5 text-xs font-medium leading-relaxed text-warning dark:border-amber-800"
          role="status"
        >
          Assistant mode — revenue totals are hidden by clinic staff settings.
          Operational counts and stock alerts remain visible.
        </p>
      ) : null}

      <div
        className="flex flex-wrap gap-1.5"
        role="tablist"
        aria-label="Summary period"
      >
        {PERIODS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={period === item.id}
            onClick={() => setPeriod(item.id)}
            className={period === item.id ? 'cp-chip-active' : 'cp-chip'}
          >
            {item.label}
          </button>
        ))}
      </div>

      {summaryQuery.isLoading ? (
        <p className="text-sm text-muted">Loading summary…</p>
      ) : null}

      {summary ? (
        <>
          <p className="text-sm text-muted">
            Period {summary.periodStart} → {summary.periodEnd}
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Patients seen"
              value={summary.patientsSeen}
              tone="accent"
            />
            <KpiCard
              label="Consultation revenue"
              value={
                <MaskedRevenue
                  hidden={hideRevenue}
                  value={formatLkr(summary.consultationRevenue)}
                />
              }
            />
            <KpiCard
              label="Medicine revenue"
              value={
                <MaskedRevenue
                  hidden={hideRevenue}
                  value={formatLkr(summary.medicineRevenue)}
                />
              }
            />
            <KpiCard
              label="Total revenue"
              value={
                <MaskedRevenue
                  hidden={hideRevenue}
                  value={formatLkr(summary.totalRevenue)}
                />
              }
              tone="success"
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <section className="cp-card xl:col-span-2">
              <div className="border-b border-border px-4 py-3">
                <h2 className="cp-section-title">Top prescribed medicines</h2>
                <p className="cp-section-sub">In-house items in this period</p>
              </div>
              {summary.topMedicines.length === 0 ? (
                <p className="px-4 py-6 text-sm text-muted">
                  No prescriptions in this period.
                </p>
              ) : (
                <ol className="divide-y divide-border">
                  {summary.topMedicines.map((med, index) => (
                    <li
                      key={med.medicineName}
                      className="flex items-center justify-between px-4 py-3 text-sm"
                    >
                      <span className="font-medium text-ink">
                        {index + 1}. {med.medicineName}
                      </span>
                      <span className="tabular-nums text-muted">
                        {med.prescriptionCount} Rx
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <div className="space-y-3.5 xl:col-span-1">
              <section className="cp-card">
                <div className="border-b border-border px-4 py-3">
                  <h2 className="cp-section-title">Low-stock alerts</h2>
                </div>
                {summary.lowStockAlerts.length === 0 ? (
                  <p className="px-4 py-6 text-sm text-muted">
                    No low-stock items.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {summary.lowStockAlerts.map((alert) => (
                      <li key={alert.id} className="px-4 py-3">
                        <p className="text-sm font-medium text-warning">
                          {alert.label}
                        </p>
                        <p className="text-sm text-muted">{alert.detail}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="cp-card">
                <div className="border-b border-border px-4 py-3">
                  <h2 className="cp-section-title">Expiring soon (≤90 days)</h2>
                </div>
                {summary.expiringSoonAlerts.length === 0 ? (
                  <p className="px-4 py-6 text-sm text-muted">
                    No batches expiring within 90 days.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {summary.expiringSoonAlerts.map((alert) => (
                      <li key={alert.id} className="px-4 py-3">
                        <p className="text-sm font-medium text-danger">
                          {alert.label}
                        </p>
                        <p className="text-sm text-muted">{alert.detail}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </>
      ) : null}

      {activeRole === 'CLINIC_DOCTOR' ? (
        <section className="cp-card cp-card-pad">
          <h2 className="cp-section-title">PDPA data ownership export</h2>
          <p className="cp-section-sub mt-1.5">
            Clinic doctor / owner export of complete patient, visit, inventory,
            and billing records for retention compliance. Each export is
            recorded in the audit log.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {(
              [
                ['csv', 'Download CSV'],
                ['html', 'Printable HTML / PDF'],
                ['pdf', 'Download PDF'],
              ] as const
            ).map(([format, label]) => (
              <button
                key={format}
                type="button"
                disabled={exportMutation.isPending}
                onClick={() => {
                  void (async () => {
                    const ok = await confirm({
                      title: 'Export clinic data?',
                      description: `Download a PDPA ownership package as ${format.toUpperCase()}. This export is recorded in the audit log.`,
                      confirmLabel: label,
                      tone: 'primary',
                    })
                    if (!ok) return
                    exportMutation.mutate(format)
                  })()
                }}
                className="cp-btn"
              >
                {label}
              </button>
            ))}
          </div>
          {exportMessage ? (
            <StatusBanner
              className="mt-2"
              message={exportMessage}
              tone={exportTone}
            />
          ) : null}

          <div className="mt-4 border-t border-border pt-3">
            <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">
              Recent audit events
            </h3>
            {auditQuery.isLoading ? (
              <p className="mt-2 text-sm text-muted">Loading audit log…</p>
            ) : (auditQuery.data?.length ?? 0) === 0 ? (
              <p className="mt-2 text-sm text-muted">
                No audit events yet for this clinic.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {(auditQuery.data ?? []).map((entry) => (
                  <li
                    key={entry.id}
                    className="rounded-lg border border-border bg-canvas px-2.5 py-1.5 text-xs text-ink-secondary"
                  >
                    <span className="font-medium">
                      {auditActionLabel(entry.action)}
                    </span>
                    <span className="text-muted">
                      {' '}
                      · {entityTypeLabel(entry.entityType)}
                      {entry.entityId ? ` ${entry.entityId.slice(0, 8)}…` : ''}
                      {entry.actorRole
                        ? ` · ${userRoleLabel(entry.actorRole)}`
                        : ''}
                      {' · '}
                      {new Date(entry.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : (
        <p className="cp-card px-3 py-2 text-xs text-muted">
          Data export and audit review are available to clinic doctors / owners
          only.
        </p>
      )}
    </div>
  )
}

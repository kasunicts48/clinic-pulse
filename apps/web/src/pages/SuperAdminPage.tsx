import { useMemo, useState } from 'react'
import { CreateTenantModal } from '../components/admin/CreateTenantModal'
import { EditTenantModal } from '../components/admin/EditTenantModal'
import { KpiCard } from '../components/layout/KpiCard'
import {
  useAdminDrugCatalog,
  useAdminMutations,
  useAdminPlans,
  useAdminTenants,
  usePendingTransfers,
} from '../hooks/useAdmin'
import { StatusBanner } from '../components/ui/StatusBanner'
import { useConfirm } from '../hooks/useConfirm'
import type {
  CreateDrugCatalogItemInput,
  InventoryUnit,
  TenantDirectoryEntry,
} from '../types/clinic'
import { notify } from '../utils/notify'
import {
  isApiForbidden,
  toUserFacingMessage,
} from '../utils/userFacingError'

function formatDate(iso?: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString()
}

const UNITS: InventoryUnit[] = [
  'BOX',
  'STRIP',
  'BOTTLE',
  'TABLET',
  'CAPSULE',
  'ML',
  'UNIT',
]

const EMPTY_DRUG: CreateDrugCatalogItemInput = {
  genericName: '',
  brandName: '',
  strength: '',
  dosageForm: 'Tablet',
  packUnit: 'STRIP',
  looseUnit: 'TABLET',
  looseUnitsPerPack: 10,
  defaultReorderLevelLoose: 20,
  suggestedUnitCostPerLoose: 0,
  suggestedSellingPricePerLoose: 0,
}

export function SuperAdminPage() {
  const confirm = useConfirm()
  const [catalogQuery, setCatalogQuery] = useState('')
  const [selectedCatalogIds, setSelectedCatalogIds] = useState<string[]>([])
  const [importTenantId, setImportTenantId] = useState('')
  const [trialDaysByTenant, setTrialDaysByTenant] = useState<
    Record<string, number>
  >({})
  const [planPriceDrafts, setPlanPriceDrafts] = useState<Record<string, string>>(
    {},
  )
  const [planSeatsDrafts, setPlanSeatsDrafts] = useState<Record<string, string>>(
    {},
  )
  const [newDrug, setNewDrug] =
    useState<CreateDrugCatalogItemInput>(EMPTY_DRUG)
  const [createTenantOpen, setCreateTenantOpen] = useState(false)
  const [editTenant, setEditTenant] = useState<TenantDirectoryEntry | null>(
    null,
  )

  const tenantsQuery = useAdminTenants(true)
  const plansQuery = useAdminPlans(true)
  const transfersQuery = usePendingTransfers(true)
  const catalogQueryResult = useAdminDrugCatalog(true, catalogQuery, true)
  const mutations = useAdminMutations()

  const tenants = tenantsQuery.data ?? []
  const plans = plansQuery.data ?? []
  const transfers = transfersQuery.data ?? []
  const catalog = catalogQueryResult.data ?? []

  const forbidden = [
    tenantsQuery.error,
    plansQuery.error,
    transfersQuery.error,
  ].some((err) => isApiForbidden(err))

  const selectedTenant: TenantDirectoryEntry | undefined = useMemo(
    () => tenants.find((row) => row.tenant_id === importTenantId),
    [tenants, importTenantId],
  )

  const run = async (
    toastCopy: { title: string; description?: string },
    action: () => Promise<unknown>,
  ) => {
    try {
      await action()
      notify.success(toastCopy.title, {
        description: toastCopy.description,
      })
    } catch (err) {
      notify.error(
        toUserFacingMessage(err, "Couldn't complete that admin action."),
      )
    }
  }

  const confirmRun = async (
    options: {
      title: string
      description: string
      confirmLabel?: string
      tone?: 'danger' | 'primary'
    },
    toastCopy: { title: string; description?: string },
    action: () => Promise<unknown>,
  ) => {
    const ok = await confirm(options)
    if (!ok) return
    await run(toastCopy, action)
  }

  if (forbidden) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="text-lg font-semibold text-ink">Super Admin</h1>
        <StatusBanner
          className="mt-3"
          tone="error"
          message="You don’t have permission to open Super Admin. Sign in with a Super Admin account."
        />
      </main>
    )
  }

  return (
    <main className="cp-page">
        <p className="cp-section-sub">
          Metadata-only tenant directory, plan controls, transfer approvals,
          suspensions, and Sri Lankan master drug catalog. Clinical notes are
          never loaded here.
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="Tenants" value={tenants.length} tone="accent" />
          <KpiCard
            label="Pending transfers"
            value={transfers.length}
            tone={transfers.length > 0 ? 'warning' : 'default'}
          />
          <KpiCard label="Plans" value={plans.length} />
          <KpiCard label="Catalog drugs" value={catalog.length} />
        </div>

        <section className="cp-card cp-card-pad">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="cp-section-title">Tenant directory</h2>
            <button
              type="button"
              className="cp-btn-primary"
              onClick={() => setCreateTenantOpen(true)}
            >
              Create clinic
            </button>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-border text-muted">
                <tr>
                  <th className="px-2 py-2 font-medium">Clinic</th>
                  <th className="px-2 py-2 font-medium">Status</th>
                  <th className="px-2 py-2 font-medium">Plan</th>
                  <th className="px-2 py-2 font-medium">Expiry</th>
                  <th className="px-2 py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {tenants.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-2 py-4 text-muted"
                    >
                      {tenantsQuery.isLoading
                        ? 'Loading tenants…'
                        : 'No tenants found.'}
                    </td>
                  </tr>
                ) : (
                  tenants.map((tenant) => {
                    const status = tenant.subscription?.status ?? '—'
                    const suspended = status === 'SUSPENDED'
                    const days = trialDaysByTenant[tenant.tenant_id] ?? 14
                    return (
                      <tr
                        key={tenant.tenant_id}
                        className="border-b border-border text-ink"
                      >
                        <td className="px-2 py-2">
                          <div className="font-medium">{tenant.clinicName}</div>
                          <div className="font-mono text-xs text-muted">
                            {tenant.tenant_id}
                          </div>
                        </td>
                        <td className="px-2 py-2">
                          {tenant.isActive ? (
                            <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800">
                              Active
                            </span>
                          ) : (
                            <span className="rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs text-red-800">
                              Deactivated
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2">
                          {tenant.subscription?.planName ?? '—'}
                        </td>
                        <td className="px-2 py-2">
                          {formatDate(
                            tenant.subscription?.currentPeriodEnd,
                          )}
                        </td>
                        <td className="px-2 py-2">
                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              className="cp-btn"
                              onClick={() => setEditTenant(tenant)}
                            >
                              Edit
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={365}
                              value={days}
                              onChange={(event) =>
                                setTrialDaysByTenant((prev) => ({
                                  ...prev,
                                  [tenant.tenant_id]: Number(event.target.value),
                                }))
                              }
                              className="w-16 rounded-lg border border-border-strong px-2 py-1.5 text-sm"
                              aria-label={`Trial days for ${tenant.clinicName}`}
                            />
                            <button
                              type="button"
                              className="cp-btn"
                              onClick={() =>
                                void confirmRun(
                                  {
                                    title: 'Extend trial?',
                                    description: `Extend trial for ${tenant.clinicName} by ${days} day(s).`,
                                    confirmLabel: 'Extend trial',
                                    tone: 'primary',
                                  },
                                  {
                                    title: 'Trial extended',
                                    description: `${tenant.clinicName} trial was extended by ${days} day(s).`,
                                  },
                                  () =>
                                    mutations.extendTrial.mutateAsync({
                                      tenantId: tenant.tenant_id,
                                      days,
                                    }),
                                )
                              }
                            >
                              Extend trial
                            </button>
                            {suspended ? (
                              <button
                                type="button"
                                className="cp-btn-primary"
                                onClick={() =>
                                  void confirmRun(
                                    {
                                      title: 'Unsuspend subscription?',
                                      description: `Restore write access for ${tenant.clinicName}.`,
                                      confirmLabel: 'Activate',
                                      tone: 'primary',
                                    },
                                    {
                                      title: 'Subscription unsuspended',
                                      description: `${tenant.clinicName} can create and update clinical records again.`,
                                    },
                                    () =>
                                      mutations.activateTenant.mutateAsync(
                                        tenant.tenant_id,
                                      ),
                                  )
                                }
                              >
                                Unsuspend
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="cp-btn-danger"
                                onClick={() =>
                                  void confirmRun(
                                    {
                                      title: 'Suspend subscription?',
                                      description: `Clinic writes for ${tenant.clinicName} will be blocked until unsuspended. Read/export remain available.`,
                                      confirmLabel: 'Suspend',
                                      tone: 'danger',
                                    },
                                    {
                                      title: 'Subscription suspended',
                                      description: `${tenant.clinicName} writes are blocked. Staff can still sign in to read and export data.`,
                                    },
                                    () =>
                                      mutations.suspendTenant.mutateAsync(
                                        tenant.tenant_id,
                                      ),
                                  )
                                }
                              >
                                Suspend
                              </button>
                            )}
                            {tenant.isActive ? (
                              <button
                                type="button"
                                className="cp-btn-danger"
                                onClick={() =>
                                  void confirmRun(
                                    {
                                      title: 'Deactivate clinic?',
                                      description: `${tenant.clinicName} staff will not be able to sign in until reactivated.`,
                                      confirmLabel: 'Deactivate',
                                      tone: 'danger',
                                    },
                                    {
                                      title: 'Clinic deactivated',
                                      description: `${tenant.clinicName} is offline. Staff cannot sign in until you reactivate it.`,
                                    },
                                    () =>
                                      mutations.deactivateTenant.mutateAsync(
                                        tenant.tenant_id,
                                      ),
                                  )
                                }
                              >
                                Deactivate
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="cp-btn-primary"
                                onClick={() =>
                                  void confirmRun(
                                    {
                                      title: 'Reactivate clinic?',
                                      description: `Restore sign-in access for ${tenant.clinicName}.`,
                                      confirmLabel: 'Reactivate',
                                      tone: 'primary',
                                    },
                                    {
                                      title: 'Clinic reactivated',
                                      description: `${tenant.clinicName} staff can sign in again.`,
                                    },
                                    () =>
                                      mutations.reactivateTenant.mutateAsync(
                                        tenant.tenant_id,
                                      ),
                                  )
                                }
                              >
                                Reactivate
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <CreateTenantModal
          open={createTenantOpen}
          isSubmitting={mutations.createTenant.isPending}
          onClose={() => setCreateTenantOpen(false)}
          onSubmit={(input) => {
            void run(
              {
                title: 'Clinic created',
                description: `${input.clinicName} is ready. Doctor login: ${input.email} (trial subscription started).`,
              },
              async () => {
                await mutations.createTenant.mutateAsync(input)
                setCreateTenantOpen(false)
              },
            )
          }}
        />
        <EditTenantModal
          open={editTenant !== null}
          tenant={editTenant}
          plans={plans}
          isSubmitting={
            mutations.updateTenant.isPending ||
            mutations.assignTenantPlan.isPending
          }
          onClose={() => setEditTenant(null)}
          onSubmit={(payload) => {
            if (!editTenant) return
            const planName = plans.find((p) => p.id === payload.planId)?.name
            void run(
              {
                title: 'Clinic updated',
                description: payload.planChanged
                  ? `${editTenant.clinicName} profile saved${planName ? ` and plan set to ${planName}` : ''}. Billing period was reset for the new plan.`
                  : `${editTenant.clinicName} profile details were saved.`,
              },
              async () => {
                await mutations.updateTenant.mutateAsync({
                  tenantId: editTenant.tenant_id,
                  input: payload.profile,
                })
                if (payload.planChanged && payload.planId) {
                  await mutations.assignTenantPlan.mutateAsync({
                    tenantId: editTenant.tenant_id,
                    planId: payload.planId,
                  })
                }
                setEditTenant(null)
              },
            )
          }}
        />

        <section className="cp-card cp-card-pad">
          <div>
            <h2 className="cp-section-title">Plan management</h2>
            <p className="cp-section-sub mt-1">
              Update pricing and assistant seats for each subscription plan.
            </p>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => {
              const draft =
                planPriceDrafts[plan.id] ?? String(plan.priceMonthly)
              const seatsDraft =
                planSeatsDrafts[plan.id] ??
                String(plan.maxAssistantAccounts ?? 0)
              return (
                <article
                  key={plan.id}
                  className="flex flex-col rounded-xl border border-border bg-canvas p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-ink">
                        {plan.name}
                      </h3>
                      <p className="mt-0.5 font-mono text-xs text-muted">
                        {plan.code}
                      </p>
                    </div>
                    {plan.isActive ? (
                      <span className="shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800">
                        Active
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs text-amber-800">
                        Inactive
                      </span>
                    )}
                  </div>
                  <p className="mt-2 min-h-10 text-sm text-muted">
                    {plan.description || 'No description'}
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-ink-secondary">
                        Price ({plan.currency})
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={draft}
                        onChange={(event) =>
                          setPlanPriceDrafts((prev) => ({
                            ...prev,
                            [plan.id]: event.target.value,
                          }))
                        }
                        className="cp-input w-full"
                        aria-label={`${plan.name} price`}
                      />
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-ink-secondary">
                        Assistant seats
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={seatsDraft}
                        onChange={(event) =>
                          setPlanSeatsDrafts((prev) => ({
                            ...prev,
                            [plan.id]: event.target.value,
                          }))
                        }
                        className="cp-input w-full"
                        aria-label={`${plan.name} assistant seats`}
                      />
                    </label>
                  </div>

                  <div className="mt-auto flex flex-wrap gap-2 pt-4">
                    <button
                      type="button"
                      className="cp-btn-primary"
                      onClick={() => {
                        const seats = Number(seatsDraft)
                        const seatCount = Number.isFinite(seats)
                          ? Math.max(0, seats)
                          : 0
                        void run(
                          {
                            title: `${plan.name} plan updated`,
                            description: `Price set to ${draft} ${plan.currency}; assistant seats set to ${seatCount}.`,
                          },
                          () =>
                            mutations.updatePlan.mutateAsync({
                              planId: plan.id,
                              input: {
                                priceMonthly: Number(draft),
                                maxAssistantAccounts: seatCount,
                              },
                            }),
                        )
                      }}
                    >
                      Save changes
                    </button>
                    <button
                      type="button"
                      className={
                        plan.isActive ? 'cp-btn-danger' : 'cp-btn'
                      }
                      onClick={() =>
                        void confirmRun(
                          {
                            title: plan.isActive
                              ? 'Deactivate plan?'
                              : 'Activate plan?',
                            description: plan.isActive
                              ? `${plan.name} will no longer be offered for new subscriptions.`
                              : `${plan.name} will become available for new subscriptions.`,
                            confirmLabel: plan.isActive
                              ? 'Deactivate'
                              : 'Activate',
                            tone: plan.isActive ? 'danger' : 'primary',
                          },
                          {
                            title: plan.isActive
                              ? `${plan.name} deactivated`
                              : `${plan.name} activated`,
                            description: plan.isActive
                              ? 'This plan is hidden from new clinic assignments.'
                              : 'This plan is available for new clinic assignments.',
                          },
                          () =>
                            mutations.updatePlan.mutateAsync({
                              planId: plan.id,
                              input: { isActive: !plan.isActive },
                            }),
                        )
                      }
                    >
                      {plan.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </section>

        <section className="cp-card cp-card-pad">
          <h2 className="cp-section-title">Pending bank transfers</h2>
          <ul className="mt-3 space-y-2">
            {transfers.length === 0 ? (
              <li className="text-sm text-muted">No pending transfers.</li>
            ) : (
              transfers.map((payment) => (
                <li
                  key={payment.id}
                  className="rounded-lg border border-border bg-canvas px-3 py-2.5 text-sm"
                >
                  <p className="font-medium text-ink">
                    {payment.amount} {payment.currency} · ref{' '}
                    {payment.bankReference ?? '—'}
                  </p>
                  <p className="text-muted">
                    Clinic ID {payment.tenant_id} ·{' '}
                    {formatDate(payment.createdAt)}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      className="cp-btn-primary"
                      onClick={() =>
                        void confirmRun(
                          {
                            title: 'Approve bank transfer?',
                            description: `Approve ${payment.amount} ${payment.currency} (ref ${payment.bankReference ?? '—'}) for clinic ${payment.tenant_id}. This may activate or renew their subscription.`,
                            confirmLabel: 'Approve',
                            tone: 'primary',
                          },
                          {
                            title: 'Bank transfer approved',
                            description: `${payment.amount} ${payment.currency} (ref ${payment.bankReference ?? '—'}) credited for clinic ${payment.tenant_id}.`,
                          },
                          () =>
                            mutations.reviewTransfer.mutateAsync({
                              paymentId: payment.id,
                              approve: true,
                            }),
                        )
                      }
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      className="cp-btn-danger"
                      onClick={() =>
                        void confirmRun(
                          {
                            title: 'Reject bank transfer?',
                            description: `Reject ${payment.amount} ${payment.currency} (ref ${payment.bankReference ?? '—'}). The clinic will remain without this payment credited.`,
                            confirmLabel: 'Reject',
                            tone: 'danger',
                          },
                          {
                            title: 'Bank transfer rejected',
                            description: `${payment.amount} ${payment.currency} (ref ${payment.bankReference ?? '—'}) was not credited.`,
                          },
                          () =>
                            mutations.reviewTransfer.mutateAsync({
                              paymentId: payment.id,
                              approve: false,
                              reviewNote: 'Rejected by super admin',
                            }),
                        )
                      }
                    >
                      Reject
                    </button>
                  </div>
                </li>
              ))
            )}
          </ul>
        </section>

        <section className="cp-card cp-card-pad">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="cp-section-title">
                Master Sri Lankan drug catalog
              </h2>
              <p className="mt-1 text-sm text-muted">
                Import baseline generics/brands into a clinic inventory as
                zero-stock SKUs (batch CATALOG).
              </p>
            </div>
            <input
              value={catalogQuery}
              onChange={(event) => setCatalogQuery(event.target.value)}
              placeholder="Search catalog…"
              className="rounded-md border border-border-strong px-3 py-1.5 text-sm"
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-1">
              Import target tenant
              <select
                value={importTenantId}
                onChange={(event) => setImportTenantId(event.target.value)}
                className="cp-input"
              >
                <option value="">Select clinic…</option>
                {tenants.map((tenant) => (
                  <option key={tenant.tenant_id} value={tenant.tenant_id}>
                    {tenant.clinicName}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={!importTenantId || selectedCatalogIds.length === 0}
              className="cp-btn-primary disabled:opacity-40"
              onClick={() =>
                void confirmRun(
                  {
                    title: 'Import catalog items?',
                    description: `Import ${selectedCatalogIds.length} selected drug(s) into ${selectedTenant?.clinicName ?? importTenantId} inventory.`,
                    confirmLabel: 'Import',
                    tone: 'primary',
                  },
                  {
                    title: 'Catalog import finished',
                    description: `${selectedCatalogIds.length} drug(s) were imported into ${selectedTenant?.clinicName ?? importTenantId} as zero-stock inventory items.`,
                  },
                  () =>
                    mutations.importCatalog.mutateAsync({
                      tenantId: importTenantId,
                      input: { catalogItemIds: selectedCatalogIds },
                    }),
                )
              }
            >
              Import selected ({selectedCatalogIds.length})
            </button>
            <button
              type="button"
              className="rounded border border-border-strong px-3 py-1.5"
              onClick={() =>
                setSelectedCatalogIds(catalog.filter((d) => d.isActive).map((d) => d.id))
              }
            >
              Select all active
            </button>
            <button
              type="button"
              className="rounded border border-border-strong px-3 py-1.5"
              onClick={() => setSelectedCatalogIds([])}
            >
              Clear
            </button>
          </div>

          <div className="mt-3 max-h-64 overflow-auto rounded border border-border">
            <table className="min-w-full text-left text-sm">
              <thead className="sticky top-0 bg-surface-muted text-muted">
                <tr>
                  <th className="px-2 py-2" />
                  <th className="px-2 py-2 font-medium">Brand</th>
                  <th className="px-2 py-2 font-medium">Generic</th>
                  <th className="px-2 py-2 font-medium">Strength</th>
                  <th className="px-2 py-2 font-medium">Form</th>
                  <th className="px-2 py-2 font-medium">Status</th>
                  <th className="px-2 py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {catalog.map((item) => {
                  const checked = selectedCatalogIds.includes(item.id)
                  return (
                    <tr
                      key={item.id}
                      className="border-t border-border text-ink"
                    >
                      <td className="px-2 py-1.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!item.isActive}
                          onChange={(event) => {
                            setSelectedCatalogIds((prev) =>
                              event.target.checked
                                ? [...prev, item.id]
                                : prev.filter((id) => id !== item.id),
                            )
                          }}
                        />
                      </td>
                      <td className="px-2 py-1.5">{item.brandName}</td>
                      <td className="px-2 py-1.5">{item.genericName}</td>
                      <td className="px-2 py-1.5">{item.strength}</td>
                      <td className="px-2 py-1.5">{item.dosageForm}</td>
                      <td className="px-2 py-1.5">
                        {item.isActive ? 'Active' : 'Inactive'}
                      </td>
                      <td className="px-2 py-1.5">
                        {item.isActive ? (
                          <button
                            type="button"
                            className="cp-btn-danger"
                            onClick={() =>
                              void confirmRun(
                                {
                                  title: 'Deactivate catalog drug?',
                                  description: `${item.brandName} (${item.genericName}) will be unavailable for new clinic imports.`,
                                  confirmLabel: 'Deactivate',
                                  tone: 'danger',
                                },
                                {
                                  title: 'Catalog drug deactivated',
                                  description: `${item.brandName} (${item.genericName}) will not appear in new clinic imports.`,
                                },
                                () =>
                                  mutations.deactivateCatalogItem.mutateAsync(
                                    item.id,
                                  ),
                              )
                            }
                          >
                            Deactivate
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="cp-btn-primary"
                            onClick={() =>
                              void confirmRun(
                                {
                                  title: 'Reactivate catalog drug?',
                                  description: `${item.brandName} will be available for clinic imports again.`,
                                  confirmLabel: 'Reactivate',
                                  tone: 'primary',
                                },
                                {
                                  title: 'Catalog drug reactivated',
                                  description: `${item.brandName} is available for clinic imports again.`,
                                },
                                () =>
                                  mutations.updateCatalogItem.mutateAsync({
                                    id: item.id,
                                    input: { isActive: true },
                                  }),
                              )
                            }
                          >
                            Reactivate
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <form
            className="mt-4 grid gap-2 rounded border border-border bg-canvas p-3 sm:grid-cols-3"
            onSubmit={(event) => {
              event.preventDefault()
              void run(
                {
                  title: 'Catalog medicine added',
                  description: `${newDrug.brandName} (${newDrug.genericName} ${newDrug.strength}) is available for clinic imports.`,
                },
                async () => {
                  await mutations.createCatalogItem.mutateAsync(newDrug)
                  setNewDrug(EMPTY_DRUG)
                },
              )
            }}
          >
            <h3 className="sm:col-span-3 text-base font-semibold text-ink">
              Add catalog medicine
            </h3>
            {(
              [
                ['genericName', 'Generic'],
                ['brandName', 'Brand'],
                ['strength', 'Strength'],
                ['dosageForm', 'Form'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="text-sm text-ink-secondary">
                {label}
                <input
                  required
                  value={String(newDrug[key])}
                  onChange={(event) =>
                    setNewDrug((prev) => ({
                      ...prev,
                      [key]: event.target.value,
                    }))
                  }
                  className="cp-input mt-1"
                />
              </label>
            ))}
            <label className="text-sm text-ink-secondary">
              Pack unit
              <select
                value={newDrug.packUnit}
                onChange={(event) =>
                  setNewDrug((prev) => ({
                    ...prev,
                    packUnit: event.target.value as InventoryUnit,
                  }))
                }
                className="cp-input mt-1"
              >
                {UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm text-ink-secondary">
              Loose unit
              <select
                value={newDrug.looseUnit}
                onChange={(event) =>
                  setNewDrug((prev) => ({
                    ...prev,
                    looseUnit: event.target.value as InventoryUnit,
                  }))
                }
                className="cp-input mt-1"
              >
                {UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm text-ink-secondary">
              Loose / pack
              <input
                type="number"
                min={1}
                required
                value={newDrug.looseUnitsPerPack}
                onChange={(event) =>
                  setNewDrug((prev) => ({
                    ...prev,
                    looseUnitsPerPack: Number(event.target.value),
                  }))
                }
                className="cp-input mt-1"
              />
            </label>
            <div className="sm:col-span-3">
              <button
                type="submit"
                className="rounded bg-accent px-3.5 py-2 text-sm font-medium text-white"
              >
                Add to master catalog
              </button>
            </div>
          </form>
        </section>
    </main>
  )
}

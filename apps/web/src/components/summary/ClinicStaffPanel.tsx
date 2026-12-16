import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useConfirm } from '../../hooks/useConfirm'
import {
  activateClinicAssistant,
  createClinicAssistant,
  deactivateClinicAssistant,
  listClinicStaff,
  updateClinicAssistant,
  updateClinicAssistantRevenue,
} from '../../services/clinicService'
import type {
  ClinicStaffMember,
  CreateClinicAssistantInput,
  UpdateClinicAssistantInput,
} from '../../types/clinic'
import { userRoleLabel } from '../../utils/displayLabels'
import { notify } from '../../utils/notify'
import { toUserFacingMessage } from '../../utils/userFacingError'
import { SkeletonInline, SkeletonTable } from '../ui/Skeleton'
import { PasswordInput } from '../ui/PasswordInput'

export interface ClinicStaffPanelProps {
  tenantId: string
  /** Real doctor/admin JWT may mutate; preview-as-assistant is read-only. */
  canManage: boolean
}

export function ClinicStaffPanel({
  tenantId,
  canManage,
}: ClinicStaffPanelProps) {
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const staffQueryKey = ['clinic-staff', tenantId] as const

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [editingMember, setEditingMember] = useState<ClinicStaffMember | null>(
    null,
  )
  const [editFullName, setEditFullName] = useState('')
  const [editEmail, setEditEmail] = useState('')

  const staffQuery = useQuery({
    queryKey: staffQueryKey,
    queryFn: () => listClinicStaff(tenantId),
  })

  const createMutation = useMutation({
    mutationFn: (input: CreateClinicAssistantInput) =>
      createClinicAssistant(tenantId, input),
    onSuccess: async (member) => {
      setFullName('')
      setEmail('')
      setPassword('')
      await queryClient.invalidateQueries({ queryKey: staffQueryKey })
      await queryClient.invalidateQueries({
        queryKey: ['audit-logs', tenantId],
      })
      notify.success('Assistant account created', {
        description: `${member.fullName} can sign in with ${member.email}.`,
      })
    },
    onError: (error: unknown) => {
      notify.error(
        toUserFacingMessage(error, "Couldn't create the assistant account."),
      )
    },
  })

  const deactivateMutation = useMutation({
    mutationFn: (userId: string) =>
      deactivateClinicAssistant(tenantId, userId),
    onSuccess: async (member) => {
      await queryClient.invalidateQueries({ queryKey: staffQueryKey })
      await queryClient.invalidateQueries({
        queryKey: ['audit-logs', tenantId],
      })
      notify.success('Assistant deactivated', {
        description: `${member.fullName} can no longer sign in until reactivated.`,
      })
    },
    onError: (error: unknown) => {
      notify.error(
        toUserFacingMessage(error, "Couldn't deactivate the assistant."),
      )
    },
  })

  const activateMutation = useMutation({
    mutationFn: (userId: string) => activateClinicAssistant(tenantId, userId),
    onSuccess: async (member) => {
      await queryClient.invalidateQueries({ queryKey: staffQueryKey })
      await queryClient.invalidateQueries({
        queryKey: ['audit-logs', tenantId],
      })
      notify.success('Assistant activated', {
        description: `${member.fullName} can sign in again.`,
      })
    },
    onError: (error: unknown) => {
      notify.error(
        toUserFacingMessage(error, "Couldn't activate the assistant."),
      )
    },
  })

  const revenueMutation = useMutation({
    mutationFn: ({
      userId,
      restrictRevenue,
    }: {
      userId: string
      restrictRevenue: boolean
    }) => updateClinicAssistantRevenue(tenantId, userId, restrictRevenue),
    onSuccess: async (member) => {
      await queryClient.invalidateQueries({ queryKey: staffQueryKey })
      notify.success(
        member.restrictRevenue
          ? 'Revenue visibility restricted'
          : 'Revenue visibility enabled',
        {
          description: member.restrictRevenue
            ? `${member.fullName} can no longer see clinic revenue totals.`
            : `${member.fullName} can see clinic revenue totals.`,
        },
      )
    },
    onError: (error: unknown) => {
      notify.error(
        toUserFacingMessage(error, "Couldn't update revenue restriction."),
      )
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({
      userId,
      input,
    }: {
      userId: string
      input: UpdateClinicAssistantInput
    }) => updateClinicAssistant(tenantId, userId, input),
    onSuccess: async (member) => {
      setEditingMember(null)
      await queryClient.invalidateQueries({ queryKey: staffQueryKey })
      notify.success('Assistant updated', {
        description: `Saved profile for ${member.fullName} (${member.email}).`,
      })
    },
    onError: (error: unknown) => {
      notify.error(
        toUserFacingMessage(error, "Couldn't update the assistant profile."),
      )
    },
  })

  const overview = staffQuery.data
  const activeAssistants = overview?.activeAssistants ?? 0
  const maxSeats = overview?.maxAssistantAccounts ?? 0
  const atSeatCap = activeAssistants >= maxSeats
  const isBusy =
    createMutation.isPending ||
    deactivateMutation.isPending ||
    activateMutation.isPending ||
    revenueMutation.isPending ||
    updateMutation.isPending

  const handleCreate = (event: FormEvent) => {
    event.preventDefault()
    if (!canManage || atSeatCap) {
      return
    }
    createMutation.mutate({
      fullName: fullName.trim(),
      email: email.trim(),
      password,
    })
  }

  return (
    <section className="cp-card cp-card-pad space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="cp-section-title">Staff</h2>
          <p className="cp-section-sub mt-1.5">
            Create, deactivate, and reactivate clinic assistant accounts. Seat
            limits come from the subscription plan.
          </p>
        </div>
        <p className="cp-tile cp-tile-pad text-sm font-semibold tabular-nums text-ink">
          {staffQuery.isLoading ? (
            <SkeletonInline label="Loading seat count" className="h-3 w-24" />
          ) : (
            `${activeAssistants} / ${maxSeats} assistants`
          )}
        </p>
      </div>

      {staffQuery.isLoading ? (
        <div className="overflow-hidden rounded-lg border border-border">
          <SkeletonTable rows={4} cols={4} label="Loading staff" />
        </div>
      ) : null}
      {staffQuery.error ? (
        <p className="text-sm text-danger">
          {toUserFacingMessage(staffQuery.error, "Couldn't load staff.")}
        </p>
      ) : null}

      {overview ? (
        <div className="overflow-hidden rounded-xl border border-border">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-border bg-canvas text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th className="px-3 py-2 font-semibold">Name</th>
                  <th className="px-3 py-2 font-semibold">Email</th>
                  <th className="px-3 py-2 font-semibold">Role</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">
                    Restrict revenue
                  </th>
                  <th className="px-3 py-2 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {overview.members.map((member) => {
                  const isAssistant = member.role === 'CLINIC_ASSISTANT'
                  const canDeactivate =
                    canManage && isAssistant && member.isActive
                  const canActivate =
                    canManage && isAssistant && !member.isActive
                  return (
                    <tr key={member.id}>
                      <td className="px-3 py-2.5 font-medium text-ink">
                        {member.fullName}
                      </td>
                      <td className="px-3 py-2.5 text-ink-secondary">
                        {member.email}
                      </td>
                      <td className="px-3 py-2.5 text-ink-secondary">
                        {userRoleLabel(member.role)}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={
                            member.isActive
                              ? 'text-sm font-medium text-ink'
                              : 'text-sm text-muted'
                          }
                        >
                          {member.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        {isAssistant ? (
                          canManage ? (
                            <label className="inline-flex items-center gap-2 text-sm text-ink-secondary">
                              <input
                                type="checkbox"
                                className="accent-accent"
                                checked={member.restrictRevenue}
                                disabled={isBusy}
                                title="Hide clinic revenue totals from this assistant"
                                onChange={(event) =>
                                  revenueMutation.mutate({
                                    userId: member.id,
                                    restrictRevenue: event.target.checked,
                                  })
                                }
                              />
                              <span className="sr-only">
                                Restrict revenue for {member.fullName}
                              </span>
                            </label>
                          ) : (
                            <span className="text-sm text-muted">
                              {member.restrictRevenue ? 'On' : 'Off'}
                            </span>
                          )
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                        {canManage && isAssistant ? (
                          <button
                            type="button"
                            className="cp-btn !min-h-8 text-xs"
                            disabled={isBusy}
                            onClick={() => {
                              setEditingMember(member)
                              setEditFullName(member.fullName)
                              setEditEmail(member.email)
                            }}
                          >
                            Edit
                          </button>
                        ) : null}
                        {canDeactivate ? (
                          <button
                            type="button"
                            className="cp-btn-danger !min-h-8 text-xs"
                            disabled={isBusy}
                            onClick={() => {
                              void (async () => {
                                const ok = await confirm({
                                  title: 'Deactivate assistant?',
                                  description: `Deactivate ${member.fullName} (${member.email}). They will not be able to sign in. This frees one assistant seat.`,
                                  confirmLabel: 'Deactivate',
                                  tone: 'danger',
                                })
                                if (!ok) return
                                deactivateMutation.mutate(member.id)
                              })()
                            }}
                          >
                            Deactivate
                          </button>
                        ) : null}
                        {canActivate ? (
                          <button
                            type="button"
                            className="cp-btn-primary !min-h-8 text-xs"
                            disabled={isBusy || atSeatCap}
                            title={
                              atSeatCap
                                ? 'Seat limit reached — deactivate another assistant first'
                                : 'Reactivate this assistant'
                            }
                            onClick={() => {
                              void (async () => {
                                const ok = await confirm({
                                  title: 'Activate assistant?',
                                  description: `Reactivate ${member.fullName} (${member.email}). They will be able to sign in again and will use one assistant seat.`,
                                  confirmLabel: 'Activate',
                                  tone: 'primary',
                                })
                                if (!ok) return
                                activateMutation.mutate(member.id)
                              })()
                            }}
                          >
                            Activate
                          </button>
                        ) : null}
                        {!canManage || !isAssistant ? (
                          <span className="text-xs text-muted">—</span>
                        ) : null}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {canManage && editingMember ? (
        <form
          className="space-y-3 rounded-xl border border-border bg-canvas p-3"
          onSubmit={(event) => {
            event.preventDefault()
            const input: UpdateClinicAssistantInput = {}
            const nextName = editFullName.trim()
            const nextEmail = editEmail.trim().toLowerCase()
            if (nextName && nextName !== editingMember.fullName) {
              input.fullName = nextName
            }
            if (nextEmail && nextEmail !== editingMember.email.toLowerCase()) {
              input.email = nextEmail
            }
            if (!input.fullName && !input.email) {
              notify.error('Change the name or email before saving.')
              return
            }
            updateMutation.mutate({ userId: editingMember.id, input })
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Edit assistant
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                Update display name or sign-in email for {editingMember.fullName}.
              </p>
            </div>
            <button
              type="button"
              className="cp-btn !min-h-8 text-xs"
              disabled={isBusy}
              onClick={() => setEditingMember(null)}
            >
              Cancel
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block text-xs text-muted">Full name</span>
              <input
                className="cp-input w-full"
                value={editFullName}
                disabled={isBusy}
                onChange={(event) => setEditFullName(event.target.value)}
                required
                minLength={2}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs text-muted">Email</span>
              <input
                type="email"
                className="cp-input w-full"
                value={editEmail}
                disabled={isBusy}
                onChange={(event) => setEditEmail(event.target.value)}
                required
              />
            </label>
          </div>
          <button
            type="submit"
            className="cp-btn-primary"
            disabled={isBusy}
          >
            {updateMutation.isPending ? 'Saving…' : 'Save changes'}
          </button>
        </form>
      ) : null}

      {canManage ? (
        <form
          className="space-y-3 rounded-xl border border-border bg-canvas p-3"
          onSubmit={handleCreate}
        >
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Create assistant
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              {atSeatCap
                ? 'Seat limit reached. Deactivate an assistant or upgrade the plan.'
                : 'Set an email and initial password for the new assistant.'}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="cp-label">
              Full name
              <input
                required
                minLength={2}
                value={fullName}
                disabled={isBusy || atSeatCap}
                onChange={(event) => setFullName(event.target.value)}
                className="cp-input mt-1"
                placeholder="Assistant name"
              />
            </label>
            <label className="cp-label">
              Email
              <input
                required
                type="email"
                value={email}
                disabled={isBusy || atSeatCap}
                onChange={(event) => setEmail(event.target.value)}
                className="cp-input mt-1"
                placeholder="assistant@clinic.lk"
              />
            </label>
            <PasswordInput
              label="Initial password"
              required
              minLength={8}
              value={password}
              disabled={isBusy || atSeatCap}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Letter + number, 8+"
              autoComplete="new-password"
              hint="At least 8 characters with a letter and a number."
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="cp-btn-primary"
              disabled={
                isBusy ||
                atSeatCap ||
                fullName.trim().length < 2 ||
                email.trim().length < 3 ||
                password.length < 8
              }
            >
              {createMutation.isPending ? 'Creating…' : 'Create assistant'}
            </button>
          </div>
        </form>
      ) : (
        <p className="text-sm text-muted">
          Sign in as a clinic doctor to create or deactivate assistants.
        </p>
      )}
    </section>
  )
}

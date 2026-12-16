import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  COMMON_DISPENSARY_MEDICINES,
  PrescriptionBuilder,
} from '../components/consultation/PrescriptionBuilder'
import { useConfirm } from '../hooks/useConfirm'
import { useRolePreview } from '../hooks/useRolePreview'
import { getActiveTenantId } from '../services/authService'
import {
  createPrescriptionTemplate,
  deletePrescriptionTemplate,
  getPrescriptionTemplates,
  listDrugCatalog,
  listInventory,
  updatePrescriptionTemplate,
} from '../services/clinicService'
import { mutateOrEnqueue } from '../services/offlineSyncService'
import type { PrescriptionItem, PrescriptionTemplate } from '../types/clinic'
import { buildMedicineSuggestions } from '../utils/prescriptionMedicines'
import {
  QUICK_PRESCRIPTION_NAME_CHIPS,
  describeTemplateSummary,
  toTemplateItemPayload,
} from '../utils/prescriptionTemplates'
import { notifyStatus as setStatus } from '../utils/notify'
import { toUserFacingMessage } from '../utils/userFacingError'
import { SkeletonInline, SkeletonList } from '../components/ui/Skeleton'

type EditorMode = 'idle' | 'create' | 'edit'

function templateToItems(
  template: PrescriptionTemplate,
  tenantId: string,
): PrescriptionItem[] {
  return template.items.map((item) => ({
    ...item,
    id: crypto.randomUUID(),
    tenant_id: tenantId,
  }))
}

export function TemplatesPage() {
  const confirm = useConfirm()
  const { sessionRole } = useRolePreview()
  const queryClient = useQueryClient()
  const TENANT_ID = getActiveTenantId()
  const canMutate =
    sessionRole === 'CLINIC_DOCTOR' || sessionRole === 'SUPER_ADMIN'
  const templatesQueryKey = ['prescription-templates', TENANT_ID] as const

  const [mode, setMode] = useState<EditorMode>('idle')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [diagnosis, setDiagnosis] = useState('')
  const [items, setItems] = useState<PrescriptionItem[]>([])

  const templatesQuery = useQuery({
    queryKey: templatesQueryKey,
    queryFn: () => getPrescriptionTemplates(TENANT_ID),
  })

  const inventoryQuery = useQuery({
    queryKey: ['inventory', TENANT_ID],
    queryFn: () => listInventory(TENANT_ID),
  })

  const drugCatalogQuery = useQuery({
    queryKey: ['drug-catalog', TENANT_ID],
    queryFn: () => listDrugCatalog(TENANT_ID),
    staleTime: 5 * 60_000,
  })

  const medicines = useMemo(
    () =>
      buildMedicineSuggestions({
        inventory: inventoryQuery.data,
        catalog: drugCatalogQuery.data,
        common: COMMON_DISPENSARY_MEDICINES,
      }),
    [inventoryQuery.data, drugCatalogQuery.data],
  )

  const templates = templatesQuery.data ?? []
  const editingTemplate = templates.find((row) => row.id === editingId) ?? null

  const resetEditor = () => {
    setMode('idle')
    setEditingId(null)
    setName('')
    setDiagnosis('')
    setItems([])
  }

  const startCreate = () => {
    setMode('create')
    setEditingId(null)
    setName('')
    setDiagnosis('')
    setItems([])
  }

  const startEdit = (template: PrescriptionTemplate) => {
    setMode('edit')
    setEditingId(template.id)
    setName(template.name)
    setDiagnosis(template.defaultDiagnosis)
    setItems(templateToItems(template, TENANT_ID))
  }

  const createMutation = useMutation({
    mutationFn: () => {
      const input = {
        name: name.trim(),
        conditionTag: 'General',
        defaultDiagnosis: diagnosis.trim() || name.trim(),
        items: toTemplateItemPayload(items),
      }
      return mutateOrEnqueue({
        tenantId: TENANT_ID,
        payload: { opType: 'createPrescriptionTemplate', input },
        execute: () => createPrescriptionTemplate(TENANT_ID, input),
      })
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: templatesQueryKey })
      if (result.outcome === 'queued') {
        setStatus(
          'Quick prescription saved offline',
          'success',
          'Template will sync when you are back online.',
        )
        resetEditor()
        return
      }
      setStatus(
        'Quick prescription created',
        'success',
        `“${result.data.name}” saved with ${result.data.items.length} medicine(s).`,
      )
      resetEditor()
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't create the quick prescription."),
        'error',
      )
    },
  })

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!editingId) {
        throw new Error('No template selected')
      }
      const templateId = editingId
      const input = {
        name: name.trim(),
        conditionTag: 'General',
        defaultDiagnosis: diagnosis.trim() || name.trim(),
        items: toTemplateItemPayload(items),
      }
      return mutateOrEnqueue({
        tenantId: TENANT_ID,
        payload: {
          opType: 'updatePrescriptionTemplate',
          templateId,
          input,
        },
        execute: () =>
          updatePrescriptionTemplate(TENANT_ID, templateId, input),
      })
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: templatesQueryKey })
      if (result.outcome === 'queued') {
        setStatus(
          'Quick prescription saved offline',
          'success',
          'Template changes will sync when you are back online.',
        )
        resetEditor()
        return
      }
      setStatus(
        'Quick prescription updated',
        'success',
        `Saved changes to “${result.data.name}”.`,
      )
      resetEditor()
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't update the quick prescription."),
        'error',
      )
    },
  })

  const deleteMutation = useMutation({
    mutationFn: ({
      templateId,
      templateName,
    }: {
      templateId: string
      templateName: string
    }) =>
      mutateOrEnqueue({
        tenantId: TENANT_ID,
        payload: {
          opType: 'deletePrescriptionTemplate',
          templateId,
          templateName,
        },
        execute: () => deletePrescriptionTemplate(TENANT_ID, templateId),
      }),
    onSuccess: async (result, variables) => {
      await queryClient.invalidateQueries({ queryKey: templatesQueryKey })
      if (result.outcome === 'queued') {
        setStatus(
          'Quick prescription deleted offline',
          'success',
          `“${variables.templateName}” will be removed on the server when online.`,
        )
        resetEditor()
        return
      }
      setStatus(
        'Quick prescription deleted',
        'success',
        `Removed “${variables.templateName}” from this clinic’s templates.`,
      )
      resetEditor()
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't delete the quick prescription."),
        'error',
      )
    },
  })

  const isSaving = createMutation.isPending || updateMutation.isPending
  const canSave =
    canMutate &&
    name.trim().length >= 2 &&
    items.length >= 1 &&
    !isSaving

  return (
    <div className="cp-page">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="cp-section-sub">
            Build multi-medicine packs ahead of clinic. Apply them from
            Consultation.
          </p>
        </div>
        {canMutate ? (
          <button
            type="button"
            className="cp-btn-primary"
            onClick={startCreate}
            disabled={mode === 'create'}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New quick prescription
          </button>
        ) : (
          <p className="text-sm text-muted">
            Only clinic doctors can create or edit templates.
          </p>
        )}
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)]">
        <section className="cp-card min-w-0">
          <div className="border-b border-border cp-section-chrome">
            <h2 className="cp-section-title">Saved templates</h2>
            <p className="cp-section-sub">
              {templatesQuery.isLoading ? (
                <SkeletonInline label="Loading templates" className="h-3 w-24" />
              ) : (
                `${templates.length} for this clinic`
              )}
            </p>
          </div>
          {templatesQuery.isLoading ? (
            <SkeletonList rows={5} label="Loading templates" />
          ) : templates.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted">
              No templates yet. Create one here, or save a chart Rx from
              Consultation.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {templates.map((template) => {
                const active = editingId === template.id && mode === 'edit'
                return (
                  <li key={template.id}>
                    <button
                      type="button"
                      onClick={() => startEdit(template)}
                      className={`flex w-full items-start justify-between gap-2 cp-section-chrome text-left transition ${
                        active
                          ? 'bg-accent/10'
                          : 'hover:bg-surface-muted/70'
                      }`}
                      aria-pressed={active}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-ink">
                          {template.name}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted">
                          {describeTemplateSummary(template)}
                        </span>
                        {template.defaultDiagnosis ? (
                          <span className="mt-1 block truncate text-xs text-ink-secondary">
                            Dx: {template.defaultDiagnosis}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="cp-card cp-card-pad min-w-0 space-y-4 overflow-x-hidden">
          {mode === 'idle' ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-ink">
                Select a template or create a new one
              </p>
              <p className="mt-1 text-sm text-muted">
                Add medicines with the same builder used in Consultation.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="cp-section-title">
                    {mode === 'create'
                      ? 'New quick prescription'
                      : `Edit · ${editingTemplate?.name ?? 'Template'}`}
                  </h2>
                  <p className="cp-section-sub mt-1">
                    Name the pack, set defaults, then add medicine lines.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="cp-btn"
                    disabled={isSaving || deleteMutation.isPending}
                    onClick={resetEditor}
                  >
                    Cancel
                  </button>
                  {mode === 'edit' && editingId && canMutate ? (
                    <button
                      type="button"
                      className="cp-btn-danger"
                      disabled={isSaving || deleteMutation.isPending}
                      onClick={() => {
                        void (async () => {
                          const label = name.trim() || 'this template'
                          const ok = await confirm({
                            title: 'Delete quick prescription?',
                            description: `Remove “${label}” from this clinic. Existing charts are not changed.`,
                            confirmLabel: 'Delete',
                            tone: 'danger',
                          })
                          if (!ok) return
                          deleteMutation.mutate({
                            templateId: editingId,
                            templateName: label,
                          })
                        })()
                      }}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Delete
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="cp-btn-primary"
                    disabled={!canSave}
                    onClick={() => {
                      if (mode === 'create') {
                        createMutation.mutate()
                      } else {
                        updateMutation.mutate()
                      }
                    }}
                  >
                    {isSaving
                      ? 'Saving…'
                      : mode === 'create'
                        ? 'Create template'
                        : 'Save changes'}
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="cp-label" htmlFor="template-name">
                    Template name
                  </label>
                  <input
                    id="template-name"
                    value={name}
                    disabled={!canMutate || isSaving}
                    onChange={(event) => setName(event.target.value)}
                    className="cp-input mt-1"
                    placeholder="e.g. URTI pack"
                  />
                  {canMutate && !isSaving ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {QUICK_PRESCRIPTION_NAME_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          className="cp-chip"
                          onClick={() => {
                            setName(chip)
                            setDiagnosis(
                              chip.replace(/\s+pack$/i, '').trim(),
                            )
                          }}
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                <label className="cp-label" htmlFor="template-diagnosis">
                  Default diagnosis
                  <span className="font-normal text-muted"> (optional)</span>
                  <input
                    id="template-diagnosis"
                    value={diagnosis}
                    disabled={!canMutate || isSaving}
                    onChange={(event) => setDiagnosis(event.target.value)}
                    className="cp-input mt-1"
                    placeholder="Filled on apply if chart diagnosis is empty"
                  />
                </label>
              </div>

              <PrescriptionBuilder
                tenantId={TENANT_ID}
                items={items}
                onChange={setItems}
                medicines={medicines}
              />
            </>
          )}
        </section>
      </div>
    </div>
  )
}

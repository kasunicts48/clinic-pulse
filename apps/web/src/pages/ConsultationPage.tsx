import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  canFinalizeWithClinicalSafety,
  ClinicalSafetyAlertBanner,
} from '../components/consultation/ClinicalSafetyAlertBanner'
import {
  ConsultationWorkspace,
  type ConsultationFormValues,
} from '../components/consultation/ConsultationWorkspace'
import { PediatricDoseHelper } from '../components/consultation/PediatricDoseHelper'
import { QuickPrescriptionActions } from '../components/consultation/QuickPrescriptionActions'
import { RepeatPrescriptionChooser } from '../components/consultation/RepeatPrescriptionChooser'
import { SaveQuickPrescriptionModal } from '../components/consultation/SaveQuickPrescriptionModal'
import { ClinicalPrintModal } from '../components/print/ClinicalPrintModal'
import { PatientHistoryDrawer } from '../components/queue/PatientHistoryDrawer'
import { useConfirm } from '../hooks/useConfirm'
import { useRolePreview } from '../hooks/useRolePreview'
import { getActiveTenantId } from '../services/authService'
import {
  COMMON_DISPENSARY_MEDICINES,
  PrescriptionBuilder,
} from '../components/consultation/PrescriptionBuilder'
import {
  applyPrescriptionTemplate,
  createPrescriptionTemplate,
  getClinicProfile,
  getPrescriptionTemplates,
  getTodayQueue,
  listDrugCatalog,
  listInventory,
  listPatientPrescriptionHistory,
  saveConsultation,
  updatePatient,
  updateQueueStatus,
} from '../services/clinicService'
import type { PrescriptionItem, QueueEntry } from '../types/clinic'
import { matchClinicalSafetyAlerts } from '../utils/clinicalSafety'
import {
  FOLLOW_UP_DATE_ERROR,
  isFollowUpDateValid,
  tomorrowLocalDateOnly,
} from '../utils/dates'
import {
  buildMedicineSuggestions,
  findDuplicateMedicine,
} from '../utils/prescriptionMedicines'
import {
  mergeTemplateItemsIntoPrescription,
  toTemplateItemPayload,
} from '../utils/prescriptionTemplates'
import { toUserFacingMessage } from '../utils/userFacingError'
import { StatusBanner, type StatusTone } from '../components/ui/StatusBanner'

function createEmptyConsultationForm(): ConsultationFormValues {
  return {
    chiefComplaint: '',
    examinationNotes: '',
    diagnosis: '',
    additionalDiagnoses: [],
    advice: '',
    followUpDate: tomorrowLocalDateOnly(),
  }
}

const CONSULTATION_ELIGIBLE_STATUSES = new Set([
  'WAITING',
  'IN_CONSULTATION',
])

function isConsultationEligible(entry: QueueEntry): boolean {
  return CONSULTATION_ELIGIBLE_STATUSES.has(entry.status)
}

function pickActiveEntry(
  entries: QueueEntry[],
  preferredEntryId?: string | null,
): QueueEntry | null {
  const eligible = entries.filter(isConsultationEligible)
  if (preferredEntryId) {
    const preferred = eligible.find((entry) => entry.id === preferredEntryId)
    if (preferred) {
      return preferred
    }
  }
  return (
    eligible.find((entry) => entry.status === 'IN_CONSULTATION') ??
    eligible.find((entry) => entry.status === 'WAITING') ??
    null
  )
}

export interface ConsultationPageProps {
  preferredQueueEntryId?: string | null
  onBackToQueue: () => void
  onGoToDispensing?: (queueEntryId: string) => void
  /** Clear App preferred consultation id after a successful finalize. */
  onConsultationFinalized?: (queueEntryId: string) => void
  /** Open the Quick Rx templates workshop tab. */
  onOpenTemplates?: () => void
}

export function ConsultationPage({
  preferredQueueEntryId = null,
  onBackToQueue,
  onGoToDispensing,
  onConsultationFinalized,
  onOpenTemplates,
}: ConsultationPageProps) {
  const confirm = useConfirm()
  const { sessionRole } = useRolePreview()
  const queryClient = useQueryClient()
  const TENANT_ID = getActiveTenantId()
  const canManageQuickPrescriptions =
    sessionRole === 'CLINIC_DOCTOR' || sessionRole === 'SUPER_ADMIN'
  const canEditClinicalFactors =
    sessionRole === 'CLINIC_DOCTOR' || sessionRole === 'SUPER_ADMIN'
  const [historyOpen, setHistoryOpen] = useState(false)
  const [clinicalFactorsError, setClinicalFactorsError] = useState<string | null>(
    null,
  )
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false)
  const [repeatChooserOpen, setRepeatChooserOpen] = useState(false)
  const [templateActionError, setTemplateActionError] = useState<string | null>(
    null,
  )
  const [form, setForm] = useState<ConsultationFormValues>(
    createEmptyConsultationForm,
  )
  const [prescriptionItems, setPrescriptionItems] = useState<PrescriptionItem[]>(
    [],
  )
  const [safetyAcknowledged, setSafetyAcknowledged] = useState(false)
  const [isPrintOpen, setIsPrintOpen] = useState(false)
  const [statusMessage, setStatusMessage] = useState(
    'Chart and prescribe — safety alerts block finalize until acknowledged.',
  )
  const [statusTone, setStatusTone] = useState<StatusTone>('neutral')
  const setStatus = (message: string, tone: StatusTone = 'neutral') => {
    setStatusMessage(message)
    setStatusTone(tone)
    if (tone === 'error') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }
  const [activeEntryId, setActiveEntryId] = useState<string | null>(
    preferredQueueEntryId,
  )
  const [postFinalizeQueueEntryId, setPostFinalizeQueueEntryId] = useState<
    string | null
  >(null)
  const templatesQueryKey = ['prescription-templates', TENANT_ID] as const

  const clinicQuery = useQuery({
    queryKey: ['clinic', TENANT_ID],
    queryFn: () => getClinicProfile(TENANT_ID),
  })

  const queueQuery = useQuery({
    queryKey: ['queue', TENANT_ID, 'today'],
    queryFn: () => getTodayQueue(TENANT_ID),
  })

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

  const prescriptionMedicines = useMemo(
    () =>
      buildMedicineSuggestions({
        inventory: inventoryQuery.data,
        catalog: drugCatalogQuery.data,
        common: COMMON_DISPENSARY_MEDICINES,
      }),
    [inventoryQuery.data, drugCatalogQuery.data],
  )

  const entries = queueQuery.data ?? []
  const consultationEntries = useMemo(
    () => entries.filter(isConsultationEligible),
    [entries],
  )
  const activeInConsultation = useMemo(
    () =>
      consultationEntries.find((entry) => entry.status === 'IN_CONSULTATION') ??
      null,
    [consultationEntries],
  )
  /** Single-active rule: while one visit is IN_CONSULTATION, selector only shows that visit. */
  const selectableConsultationEntries = useMemo(() => {
    if (activeInConsultation) {
      return [activeInConsultation]
    }
    return consultationEntries.filter((entry) => entry.status === 'WAITING')
  }, [consultationEntries, activeInConsultation])
  const activeEntry = useMemo(
    () =>
      pickActiveEntry(
        consultationEntries,
        activeEntryId ?? preferredQueueEntryId,
      ),
    [consultationEntries, activeEntryId, preferredQueueEntryId],
  )

  const prescriptionHistoryQuery = useQuery({
    queryKey: [
      'prescription-history',
      TENANT_ID,
      activeEntry?.patientId ?? 'none',
    ],
    queryFn: () =>
      listPatientPrescriptionHistory(TENANT_ID, activeEntry!.patientId),
    enabled: Boolean(activeEntry?.patientId),
  })

  const applyTemplateMutation = useMutation({
    mutationFn: (templateId: string) =>
      applyPrescriptionTemplate(TENANT_ID, templateId),
    onSuccess: (applied) => {
      let merged = mergeTemplateItemsIntoPrescription(
        [],
        applied.items,
        TENANT_ID,
      )
      setPrescriptionItems((current) => {
        merged = mergeTemplateItemsIntoPrescription(
          current,
          applied.items,
          TENANT_ID,
        )
        return merged.items
      })
      setForm((prev) => ({
        ...prev,
        diagnosis: prev.diagnosis.trim()
          ? prev.diagnosis
          : applied.diagnosis,
      }))
      if (merged.addedCount === 0) {
        setStatus(
          `“${applied.name}” — all ${merged.skippedCount} medicine(s) were already on this chart.`,
          'neutral',
        )
        return
      }
      const skipNote =
        merged.skippedCount > 0
          ? ` Skipped ${merged.skippedCount} duplicate(s).`
          : ''
      setStatus(
        `Applied quick prescription “${applied.name}” — added ${merged.addedCount} line(s).${skipNote} Review before finalize.`,
        'success',
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't apply the quick prescription."),
        'error',
      )
    },
  })

  const createTemplateMutation = useMutation({
    mutationFn: (input: {
      name: string
      conditionTag: string
      defaultDiagnosis: string
    }) =>
      createPrescriptionTemplate(TENANT_ID, {
        name: input.name,
        conditionTag: input.conditionTag,
        defaultDiagnosis: input.defaultDiagnosis,
        items: toTemplateItemPayload(prescriptionItems),
      }),
    onSuccess: async (template) => {
      setTemplateActionError(null)
      setSaveTemplateOpen(false)
      await queryClient.invalidateQueries({ queryKey: templatesQueryKey })
      setStatus(
        `Saved quick prescription “${template.name}” (${template.items.length} medicines).`,
        'success',
      )
    },
    onError: (error: unknown) => {
      setTemplateActionError(
        toUserFacingMessage(error, "Couldn't save the quick prescription."),
      )
    },
  })

  const updateClinicalFactorsMutation = useMutation({
    mutationFn: (input: {
      patientId: string
      allergies: string[]
      chronicConditions: string[]
    }) =>
      updatePatient(TENANT_ID, input.patientId, {
        allergies: input.allergies,
        chronicConditions: input.chronicConditions,
      }),
    onSuccess: async (patient) => {
      setClinicalFactorsError(null)
      await queryClient.invalidateQueries({
        queryKey: ['queue', TENANT_ID, 'today'],
      })
      await queryClient.invalidateQueries({
        queryKey: ['patient-profile', TENANT_ID, patient.id],
      })
      setStatus(
        `Updated allergies and chronic conditions for ${patient.fullName}.`,
        'success',
      )
    },
    onError: (error: unknown) => {
      setClinicalFactorsError(
        toUserFacingMessage(error, "Couldn't update clinical factors."),
      )
    },
  })

  const finalizeMutation = useMutation({
    mutationFn: async () => {
      if (!activeEntry) {
        throw new Error('No active consultation patient')
      }
      if (!clinicQuery.data) {
        throw new Error('Clinic profile not loaded')
      }
      const queueEntryId = activeEntry.id
      await updateQueueStatus(TENANT_ID, queueEntryId, 'IN_CONSULTATION')
      const consultation = await saveConsultation(TENANT_ID, {
        queueEntryId,
        patientId: activeEntry.patientId,
        doctorName: 'Dr. N. Jayawardena',
        slmcNumber: clinicQuery.data.slmcNumber,
        chiefComplaint: form.chiefComplaint,
        examinationNotes: form.examinationNotes,
        diagnosis: form.diagnosis,
        additionalDiagnoses: form.additionalDiagnoses,
        vitals: activeEntry.vitals,
        items: prescriptionItems,
        advice: form.advice || undefined,
        followUpDate: form.followUpDate || undefined,
      })
      return { consultation, queueEntryId }
    },
    onSuccess: async ({ queueEntryId }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['queue', TENANT_ID] }),
        queryClient.invalidateQueries({ queryKey: ['dispensing', TENANT_ID] }),
      ])
      await queryClient.refetchQueries({
        queryKey: ['queue', TENANT_ID, 'today'],
      })

      setForm(createEmptyConsultationForm())
      setPrescriptionItems([])
      setSafetyAcknowledged(false)
      setHistoryOpen(false)
      setIsPrintOpen(false)

      onConsultationFinalized?.(queueEntryId)
      setPostFinalizeQueueEntryId(queueEntryId)

      const freshQueue =
        queryClient.getQueryData<QueueEntry[]>(['queue', TENANT_ID, 'today']) ??
        []
      const nextWaiting = freshQueue.find(
        (entry) => entry.status === 'WAITING',
      )
      setActiveEntryId(nextWaiting?.id ?? null)
      setStatusMessage('')
      setStatusTone('neutral')
    },
    onError: (error: unknown) => {
      setStatus(toUserFacingMessage(error, "Couldn't finalize the consultation."), 'error')
    },
  })

  const safetyAlerts = useMemo(() => {
    if (!activeEntry) {
      return []
    }
    return matchClinicalSafetyAlerts(
      {
        allergies: activeEntry.patient.allergies,
        chronicConditions: activeEntry.patient.chronicConditions,
        age: activeEntry.patient.age,
        gender: activeEntry.patient.gender,
      },
      prescriptionItems.map((item) => ({
        id: item.id,
        medicineName: item.medicineName,
        genericName: item.genericName,
        strength: item.strength,
      })),
    )
  }, [activeEntry, prescriptionItems])

  const canFinalize = canFinalizeWithClinicalSafety(
    safetyAlerts,
    safetyAcknowledged,
  )

  useEffect(() => {
    if (!preferredQueueEntryId) {
      return
    }
    const preferred = consultationEntries.find(
      (entry) => entry.id === preferredQueueEntryId,
    )
    if (preferred) {
      setActiveEntryId(preferred.id)
      return
    }
    // Preferred visit left consultation eligibility (finalized / dispensing / done).
    setActiveEntryId(null)
  }, [preferredQueueEntryId, consultationEntries])

  useEffect(() => {
    setForm(createEmptyConsultationForm())
    setPrescriptionItems([])
    setSafetyAcknowledged(false)
    setHistoryOpen(false)
  }, [activeEntry?.id])

  useEffect(() => {
    setSafetyAcknowledged(false)
  }, [safetyAlerts])

  return (
    <div className="cp-page max-w-5xl">
      {postFinalizeQueueEntryId ? (
        <div className="cp-card flex flex-wrap items-center gap-2.5 border-emerald-200 bg-success-soft p-3 sm:p-3.5 dark:border-emerald-800">
          <p className="min-w-0 flex-1 text-sm font-semibold text-success">
            Sent to dispensing
          </p>
          <button
            type="button"
            className="cp-btn-primary"
            onClick={() => {
              const entryId = postFinalizeQueueEntryId
              setPostFinalizeQueueEntryId(null)
              onGoToDispensing?.(entryId)
            }}
          >
            Go to Dispensing
          </button>
          <button
            type="button"
            className="cp-btn"
            onClick={() => {
              setPostFinalizeQueueEntryId(null)
              onBackToQueue()
            }}
          >
            Back to Queue
          </button>
        </div>
      ) : (
        <StatusBanner message={statusMessage} tone={statusTone} />
      )}

      <div className="cp-card flex flex-wrap items-center justify-between gap-2.5 p-3 sm:p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {selectableConsultationEntries.length > 0 ? (
            <div className="flex items-center gap-2 text-sm text-muted">
              <label htmlFor="consultation-active-patient" className="shrink-0">
                Active patient
              </label>
              <div className="relative min-w-[14rem]">
                <select
                  id="consultation-active-patient"
                  className="cp-input w-full min-h-9 cursor-pointer appearance-none py-2 pr-9 text-sm"
                  value={activeEntry?.id ?? ''}
                  onChange={(event) => {
                    const nextId = event.target.value
                    if (
                      activeInConsultation &&
                      nextId !== activeInConsultation.id
                    ) {
                      setStatus(
                        'Finish or park the current consultation first.',
                        'error',
                      )
                      return
                    }
                    setActiveEntryId(nextId)
                  }}
                  title={
                    activeInConsultation
                      ? 'Park or finish the current consultation before switching patients'
                      : undefined
                  }
                >
                  {selectableConsultationEntries.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.tokenNumber} — {entry.patient.fullName}
                      {entry.status === 'IN_CONSULTATION' ? ' (active)' : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-muted"
                  aria-hidden
                />
              </div>
            </div>
          ) : null}
          <button type="button" onClick={onBackToQueue} className="cp-btn">
            Back to queue
          </button>
        </div>
      </div>

      <div className="space-y-3.5">
        {queueQuery.isLoading ? (
          <p className="text-sm text-muted">Loading active patient…</p>
        ) : null}

        {!queueQuery.isLoading && !activeEntry ? (
          <div className="cp-card border-dashed px-4 py-8 text-center">
            <p className="text-sm leading-relaxed text-muted">
              {postFinalizeQueueEntryId
                ? 'Patient chart cleared. Choose where to go next, or wait for the next patient.'
                : 'No patients in today’s queue for consultation.'}
            </p>
            {!postFinalizeQueueEntryId ? (
              <button
                type="button"
                onClick={onBackToQueue}
                className="cp-btn-primary mt-3"
              >
                Return to queue
              </button>
            ) : null}
          </div>
        ) : null}

        {activeEntry ? (
          <div className="space-y-3.5">
            <ConsultationWorkspace
              patient={activeEntry.patient}
              vitals={activeEntry.vitals}
              tokenNumber={activeEntry.tokenNumber}
              values={form}
              onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
              onOpenHistory={() => setHistoryOpen(true)}
            />
            <QuickPrescriptionActions
              templates={templatesQuery.data ?? []}
              isLoadingTemplates={templatesQuery.isLoading}
              canRepeatLast={(prescriptionHistoryQuery.data?.length ?? 0) > 0}
              isApplying={applyTemplateMutation.isPending}
              canManageTemplates={canManageQuickPrescriptions}
              canSaveCurrent={prescriptionItems.length > 0}
              currentItemCount={prescriptionItems.length}
              onSaveCurrent={() => {
                setTemplateActionError(null)
                setSaveTemplateOpen(true)
              }}
              onManageTemplates={
                onOpenTemplates
                  ? () => {
                      onOpenTemplates()
                    }
                  : undefined
              }
              onApplyTemplate={(template) => {
                applyTemplateMutation.mutate(template.id)
              }}
              onRepeatLast={() => {
                setRepeatChooserOpen(true)
                void prescriptionHistoryQuery.refetch()
              }}
            />
            <PrescriptionBuilder
              tenantId={TENANT_ID}
              items={prescriptionItems}
              onChange={setPrescriptionItems}
              medicines={prescriptionMedicines}
            />
            <PediatricDoseHelper
              initialWeightKg={activeEntry.vitals.weightKg}
              patientAgeYears={activeEntry.patient.age}
              onApplyToPrescription={(draft) => {
                const duplicate = findDuplicateMedicine(prescriptionItems, {
                  medicineName: draft.medicineName,
                  genericName: draft.genericName,
                  strength: draft.strength,
                })
                if (duplicate) {
                  setStatus(duplicate.message, 'error')
                  window.setTimeout(() => {
                    setStatusMessage((prev) =>
                      prev === duplicate.message ? '' : prev,
                    )
                  }, 3200)
                  return
                }
                setPrescriptionItems((prev) => [
                  ...prev,
                  {
                    ...draft,
                    id: crypto.randomUUID(),
                    tenant_id: TENANT_ID,
                  },
                ])
                setStatus(
                  `Pediatric dose applied: ${draft.medicineName} ${draft.dosage} ${draft.frequency}.`,
                  'success',
                )
              }}
            />
            <ClinicalSafetyAlertBanner
              alerts={safetyAlerts}
              acknowledged={safetyAcknowledged}
              onAcknowledgedChange={setSafetyAcknowledged}
            />
            <div className="cp-card flex flex-wrap items-center justify-end gap-2.5 p-3 sm:p-3.5">
              <button
                type="button"
                disabled={!clinicQuery.data}
                onClick={() => setIsPrintOpen(true)}
                className="cp-btn"
              >
                Print documents
              </button>
              <button
                type="button"
                disabled={!canFinalize || finalizeMutation.isPending}
                onClick={() => {
                  void (async () => {
                    if (!canFinalize) {
                      setStatus(
                        'Acknowledge clinical safety alerts before finalizing.',
                        'error',
                      )
                      return
                    }
                    if (!isFollowUpDateValid(form.followUpDate)) {
                      setStatus(FOLLOW_UP_DATE_ERROR, 'error')
                      return
                    }
                    const patientName =
                      activeEntry?.patient.fullName ?? 'this patient'
                    const ok = await confirm({
                      title: 'Finalize consultation?',
                      description: `Save chart and prescription for ${patientName}, then move the visit to dispensing. This cannot be undone from the board.`,
                      confirmLabel: 'Finalize',
                      tone: 'primary',
                    })
                    if (!ok) return
                    finalizeMutation.mutate()
                  })()
                }}
                className="cp-btn-primary"
              >
                {finalizeMutation.isPending
                  ? 'Finalizing…'
                  : 'Finalize consultation'}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <PatientHistoryDrawer
        open={historyOpen && activeEntry !== null}
        patient={activeEntry?.patient ?? null}
        canEditClinicalFactors={canEditClinicalFactors}
        isSavingClinicalFactors={updateClinicalFactorsMutation.isPending}
        clinicalFactorsError={clinicalFactorsError}
        onClose={() => {
          if (updateClinicalFactorsMutation.isPending) {
            return
          }
          setClinicalFactorsError(null)
          setHistoryOpen(false)
        }}
        onSaveClinicalFactors={(input) => {
          if (!activeEntry) {
            return
          }
          setClinicalFactorsError(null)
          updateClinicalFactorsMutation.mutate({
            patientId: activeEntry.patientId,
            allergies: input.allergies,
            chronicConditions: input.chronicConditions,
          })
        }}
      />
      <RepeatPrescriptionChooser
        open={repeatChooserOpen}
        prescriptions={prescriptionHistoryQuery.data ?? []}
        isLoading={prescriptionHistoryQuery.isFetching}
        errorMessage={
          prescriptionHistoryQuery.error
            ? toUserFacingMessage(
                prescriptionHistoryQuery.error,
                "Couldn't load past prescriptions.",
              )
            : null
        }
        onClose={() => setRepeatChooserOpen(false)}
        onApply={({ snapshot, items, fillDiagnosis }) => {
          let merged = mergeTemplateItemsIntoPrescription(
            [],
            items,
            TENANT_ID,
          )
          setPrescriptionItems((current) => {
            merged = mergeTemplateItemsIntoPrescription(
              current,
              items,
              TENANT_ID,
            )
            return merged.items
          })
          if (fillDiagnosis) {
            setForm((prev) => ({
              ...prev,
              diagnosis: prev.diagnosis.trim()
                ? prev.diagnosis
                : snapshot.diagnosis,
            }))
          }
          setRepeatChooserOpen(false)
          if (merged.addedCount === 0) {
            setStatus(
              'All selected medicines were already on this chart.',
              'neutral',
            )
            return
          }
          const skipNote =
            merged.skippedCount > 0
              ? ` Skipped ${merged.skippedCount} duplicate(s).`
              : ''
          const label = snapshot.diagnosis.trim() || 'past prescription'
          setStatus(
            `Added ${merged.addedCount} medicine(s) from “${label}”.${skipNote} Review before finalize.`,
            'success',
          )
        }}
      />
      <SaveQuickPrescriptionModal
        open={saveTemplateOpen}
        itemCount={prescriptionItems.length}
        medicineNames={prescriptionItems.map((item) => item.medicineName)}
        chartDiagnosis={form.diagnosis.trim()}
        isSubmitting={createTemplateMutation.isPending}
        errorMessage={templateActionError}
        onClose={() => {
          if (createTemplateMutation.isPending) {
            return
          }
          setSaveTemplateOpen(false)
          setTemplateActionError(null)
        }}
        onSave={(input) => {
          setTemplateActionError(null)
          createTemplateMutation.mutate(input)
        }}
      />
      {clinicQuery.data && activeEntry ? (
        <ClinicalPrintModal
          open={isPrintOpen}
          onClose={() => setIsPrintOpen(false)}
          clinic={clinicQuery.data}
          patient={activeEntry.patient}
          doctorName="Dr. N. Jayawardena"
          doctorSlmcNumber={clinicQuery.data.slmcNumber}
          diagnosis={form.diagnosis}
          additionalDiagnoses={form.additionalDiagnoses}
          advice={form.advice}
          chiefComplaint={form.chiefComplaint}
          examinationNotes={form.examinationNotes}
          items={prescriptionItems}
        />
      ) : null}
    </div>
  )
}

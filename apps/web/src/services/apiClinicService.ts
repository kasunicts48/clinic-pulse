import type {
  BankTransferSubmitResult,
  BillRecord,
  ClinicStaffMember,
  ClinicStaffOverview,
  ClinicStaffSettings,
  ClinicSubscription,
  CreateClinicAssistantInput,
  UpdateClinicAssistantInput,
  ClinicSummaryPeriod,
  ClinicSummaryReport,
  ConsultationRecord,
  CreateSubscriptionCheckoutInput,
  AuditLogEntry,
  ImportCatalogInput,
  ImportCatalogResult,
  InventoryItem,
  MasterDrugCatalogItem,
  Patient,
  PrescriptionTemplate,
  QueueEntry,
  QueueStatus,
  SubmitBankTransferInput,
  SubscriptionCheckoutResult,
  SubscriptionInvoice,
  SubscriptionPayment,
  SubscriptionPlan,
  SubstitutionLogEntry,
  TenantClinic,
  TenantExportFile,
  TenantExportFormat,
  VisitRecord,
  Vitals,
} from '../types/clinic'
import type {
  AddToQueueInput,
  AppliedPrescriptionTemplate,
  CompleteDispensingResult,
  CreateBillInput,
  CreateInventoryItemInput,
  CreateInventoryItemsBatchInput,
  CreateInventoryItemsBatchResult,
  CreateSubstitutionLogEntryInput,
  DispensingJob,
  LastPrescriptionSnapshot,
  PastPrescriptionSnapshot,
  PatientDirectoryPage,
  PatientProfile,
  RegisterPatientInput,
  SaveConsultationInput,
  SubstituteDispenseItemInput,
  UpdateInventoryItemInput,
  UpdatePatientInput,
} from '../types/clinicApi'

export type ApiClinicConfig = {
  baseUrl: string
  tenantId: string
  accessToken: string
}

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export const UNAUTHORIZED_EVENT = 'clinicpulse:unauthorized'

export type UnauthorizedEventDetail = {
  reason: 'session_expired'
  message: string
}

const SESSION_EXPIRED_MESSAGE =
  'Your session expired. Please sign in again.'

const DEFAULT_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:3001'

let runtimeConfig: ApiClinicConfig = {
  baseUrl: DEFAULT_BASE_URL.replace(/\/$/, ''),
  tenantId: import.meta.env.VITE_TENANT_ID?.trim() || '',
  accessToken: import.meta.env.VITE_AUTH_TOKEN?.trim() || '',
}

type SessionRefreshHandler = () => Promise<boolean>

let sessionRefreshHandler: SessionRefreshHandler | null = null
let refreshInFlight: Promise<boolean> | null = null

export function registerSessionRefreshHandler(
  handler: SessionRefreshHandler,
): void {
  sessionRefreshHandler = handler
}

export async function tryRefreshSession(): Promise<boolean> {
  if (!sessionRefreshHandler) return false
  if (!refreshInFlight) {
    refreshInFlight = sessionRefreshHandler()
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null
      })
  }
  return refreshInFlight
}

function emitSessionExpired(): void {
  window.dispatchEvent(
    new CustomEvent<UnauthorizedEventDetail>(UNAUTHORIZED_EVENT, {
      detail: {
        reason: 'session_expired',
        message: SESSION_EXPIRED_MESSAGE,
      },
    }),
  )
}

export function configureApiClinicService(
  partial: Partial<ApiClinicConfig>,
): ApiClinicConfig {
  runtimeConfig = {
    ...runtimeConfig,
    ...partial,
    baseUrl: (partial.baseUrl ?? runtimeConfig.baseUrl).replace(/\/$/, ''),
  }
  return { ...runtimeConfig }
}

export function getApiClinicConfig(): ApiClinicConfig {
  return { ...runtimeConfig }
}

function requireAuthConfig(tenantId: string): ApiClinicConfig {
  const config = getApiClinicConfig()
  const resolvedTenantId = tenantId || config.tenantId
  if (!resolvedTenantId) {
    throw new Error(
      'API tenant_id is missing. Set VITE_TENANT_ID or call configureApiClinicService().',
    )
  }
  if (!config.accessToken) {
    throw new Error(
      'API auth token is missing. Set VITE_AUTH_TOKEN or call configureApiClinicService().',
    )
  }
  return {
    ...config,
    tenantId: resolvedTenantId,
  }
}

function readErrorDetail(
  body: { message?: string | string[] } | null,
  fallback: string,
): string {
  if (!body) return fallback
  if (Array.isArray(body.message)) return body.message.join(', ')
  if (typeof body.message === 'string') return body.message
  return fallback
}

async function apiFetch(
  path: string,
  init: RequestInit | undefined,
  config: ApiClinicConfig,
): Promise<Response> {
  try {
    return await fetch(`${config.baseUrl}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.accessToken}`,
        'x-tenant-id': config.tenantId,
        ...(init?.headers ?? {}),
      },
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw error
    }
    throw new ApiError(0, 'Failed to fetch')
  }
}

async function readFailedResponseDetail(response: Response): Promise<string> {
  let detail = response.statusText
  try {
    const body = (await response.json()) as {
      message?: string | string[]
    }
    detail = readErrorDetail(body, detail)
  } catch {
    // keep statusText
  }
  return detail
}

async function apiRequest<T>(
  tenantId: string,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const config = requireAuthConfig(tenantId)
  let response = await apiFetch(path, init, config)

  if (response.status === 401) {
    const refreshed = await tryRefreshSession()
    if (refreshed) {
      const retryConfig = requireAuthConfig(tenantId)
      response = await apiFetch(path, init, retryConfig)
    } else {
      emitSessionExpired()
      const detail = await readFailedResponseDetail(response)
      throw new ApiError(401, detail || SESSION_EXPIRED_MESSAGE)
    }
  }

  if (!response.ok) {
    const detail = await readFailedResponseDetail(response)
    if (response.status === 401) {
      emitSessionExpired()
    }
    throw new ApiError(response.status, detail)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

export async function getClinicProfile(tenantId: string): Promise<TenantClinic> {
  return apiRequest<TenantClinic>(tenantId, '/queue/clinic-profile')
}

export async function searchPatients(
  tenantId: string,
  query: string,
): Promise<Patient[]> {
  const q = encodeURIComponent(query.trim())
  return apiRequest<Patient[]>(tenantId, `/patients/search?q=${q}`)
}

export async function listPatients(
  tenantId: string,
  input: {
    q?: string
    page?: number
    pageSize?: number
    includeInactive?: boolean
  } = {},
): Promise<PatientDirectoryPage> {
  const params = new URLSearchParams()
  if (input.q?.trim()) {
    params.set('q', input.q.trim())
  }
  if (input.page) {
    params.set('page', String(input.page))
  }
  if (input.pageSize) {
    params.set('pageSize', String(input.pageSize))
  }
  if (input.includeInactive) {
    params.set('includeInactive', 'true')
  }
  const query = params.toString()
  return apiRequest<PatientDirectoryPage>(
    tenantId,
    query ? `/patients?${query}` : '/patients',
  )
}

export async function getPatientProfile(
  tenantId: string,
  patientId: string,
): Promise<PatientProfile> {
  return apiRequest<PatientProfile>(
    tenantId,
    `/patients/${encodeURIComponent(patientId)}/profile`,
  )
}

export async function getPatient(
  tenantId: string,
  patientId: string,
): Promise<Patient> {
  return apiRequest<Patient>(
    tenantId,
    `/patients/${encodeURIComponent(patientId)}`,
  )
}

export async function registerPatient(
  tenantId: string,
  input: RegisterPatientInput,
): Promise<Patient> {
  return apiRequest<Patient>(tenantId, '/patients', {
    method: 'POST',
    body: JSON.stringify({
      fullName: input.fullName,
      nic: input.nic,
      dob: input.dob,
      age: input.age,
      gender: input.gender,
      phone: input.phone,
      address: input.address,
      allergies: input.allergies,
      chronicConditions: input.chronicConditions,
      clinicPatientCode: input.clinicPatientCode,
    }),
  })
}

export async function updatePatient(
  tenantId: string,
  patientId: string,
  input: UpdatePatientInput,
): Promise<Patient> {
  return apiRequest<Patient>(
    tenantId,
    `/patients/${encodeURIComponent(patientId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  )
}

export async function deactivatePatient(
  tenantId: string,
  patientId: string,
): Promise<Patient> {
  return apiRequest<Patient>(
    tenantId,
    `/patients/${encodeURIComponent(patientId)}/deactivate`,
    { method: 'POST' },
  )
}

export async function activatePatient(
  tenantId: string,
  patientId: string,
): Promise<Patient> {
  return apiRequest<Patient>(
    tenantId,
    `/patients/${encodeURIComponent(patientId)}/activate`,
    { method: 'POST' },
  )
}

export async function getPatientVisitHistory(
  tenantId: string,
  patientId: string,
): Promise<VisitRecord[]> {
  return apiRequest<VisitRecord[]>(
    tenantId,
    `/patients/${encodeURIComponent(patientId)}/visits`,
  )
}

export async function getTodayQueue(tenantId: string): Promise<QueueEntry[]> {
  return apiRequest<QueueEntry[]>(tenantId, '/queue/today')
}

export async function addToQueue(
  tenantId: string,
  input: AddToQueueInput,
): Promise<QueueEntry> {
  return apiRequest<QueueEntry>(tenantId, '/queue', {
    method: 'POST',
    body: JSON.stringify({
      patientId: input.patientId,
      visitType: input.visitType,
      vitals: input.vitals,
    }),
  })
}

export async function updateQueueStatus(
  tenantId: string,
  queueEntryId: string,
  status: QueueStatus,
): Promise<QueueEntry> {
  return apiRequest<QueueEntry>(
    tenantId,
    `/queue/${encodeURIComponent(queueEntryId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
  )
}

export async function updateQueueVitals(
  tenantId: string,
  queueEntryId: string,
  vitals: Vitals,
): Promise<QueueEntry> {
  return apiRequest<QueueEntry>(
    tenantId,
    `/queue/${encodeURIComponent(queueEntryId)}/vitals`,
    {
      method: 'PATCH',
      body: JSON.stringify({ vitals }),
    },
  )
}

export async function getPrescriptionTemplates(
  tenantId: string,
): Promise<PrescriptionTemplate[]> {
  return apiRequest<PrescriptionTemplate[]>(tenantId, '/prescriptions/templates')
}

export async function createPrescriptionTemplate(
  tenantId: string,
  input: Omit<PrescriptionTemplate, 'id' | 'tenant_id'>,
): Promise<PrescriptionTemplate> {
  return apiRequest<PrescriptionTemplate>(tenantId, '/prescriptions/templates', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function updatePrescriptionTemplate(
  tenantId: string,
  templateId: string,
  input: Partial<Omit<PrescriptionTemplate, 'id' | 'tenant_id'>>,
): Promise<PrescriptionTemplate> {
  return apiRequest<PrescriptionTemplate>(
    tenantId,
    `/prescriptions/templates/${encodeURIComponent(templateId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  )
}

export async function deletePrescriptionTemplate(
  tenantId: string,
  templateId: string,
): Promise<{ deleted: boolean; id: string }> {
  return apiRequest<{ deleted: boolean; id: string }>(
    tenantId,
    `/prescriptions/templates/${encodeURIComponent(templateId)}`,
    { method: 'DELETE' },
  )
}

export async function applyPrescriptionTemplate(
  tenantId: string,
  templateId: string,
): Promise<AppliedPrescriptionTemplate> {
  return apiRequest<AppliedPrescriptionTemplate>(
    tenantId,
    `/prescriptions/templates/${encodeURIComponent(templateId)}/apply`,
    { method: 'POST' },
  )
}

export async function getLastPrescriptionForPatient(
  tenantId: string,
  patientId: string,
): Promise<LastPrescriptionSnapshot | null> {
  return apiRequest<LastPrescriptionSnapshot | null>(
    tenantId,
    `/prescriptions/patients/${encodeURIComponent(patientId)}/last`,
  )
}

export async function listPatientPrescriptionHistory(
  tenantId: string,
  patientId: string,
): Promise<PastPrescriptionSnapshot[]> {
  return apiRequest<PastPrescriptionSnapshot[]>(
    tenantId,
    `/prescriptions/patients/${encodeURIComponent(patientId)}/history`,
  )
}

export async function saveConsultation(
  tenantId: string,
  input: SaveConsultationInput,
): Promise<ConsultationRecord> {
  return apiRequest<ConsultationRecord>(tenantId, '/consultations', {
    method: 'POST',
    body: JSON.stringify({
      queueEntryId: input.queueEntryId,
      patientId: input.patientId,
      doctorName: input.doctorName,
      slmcNumber: input.slmcNumber,
      chiefComplaint: input.chiefComplaint,
      examinationNotes: input.examinationNotes,
      diagnosis: input.diagnosis,
      additionalDiagnoses: input.additionalDiagnoses ?? [],
      vitals: input.vitals,
      items: input.items.map((item) => ({
        id: item.id,
        medicineName: item.medicineName,
        genericName: item.genericName,
        strength: item.strength,
        dosage: item.dosage,
        frequency: item.frequency,
        customFrequency: item.customFrequency,
        durationDays: item.durationDays,
        mealTiming: item.mealTiming,
        dispenseSource: item.dispenseSource,
        quantityToDispense: item.quantityToDispense,
        instructions: item.instructions,
      })),
      advice: input.advice,
      followUpDate: input.followUpDate,
    }),
  })
}

export async function getConsultationByQueueEntry(
  tenantId: string,
  queueEntryId: string,
): Promise<ConsultationRecord> {
  return apiRequest<ConsultationRecord>(
    tenantId,
    `/consultations/by-queue/${encodeURIComponent(queueEntryId)}`,
  )
}

export async function listInventory(
  tenantId: string,
  options?: { includeInactive?: boolean },
): Promise<InventoryItem[]> {
  const suffix = options?.includeInactive ? '?includeInactive=true' : ''
  return apiRequest<InventoryItem[]>(tenantId, `/inventory${suffix}`)
}

export async function searchInventory(
  tenantId: string,
  query: string,
  options?: { includeInactive?: boolean },
): Promise<InventoryItem[]> {
  const params = new URLSearchParams()
  params.set('q', query.trim())
  if (options?.includeInactive) {
    params.set('includeInactive', 'true')
  }
  return apiRequest<InventoryItem[]>(
    tenantId,
    `/inventory/search?${params.toString()}`,
  )
}

export async function deactivateInventoryItem(
  tenantId: string,
  inventoryItemId: string,
): Promise<InventoryItem> {
  return apiRequest<InventoryItem>(
    tenantId,
    `/inventory/${encodeURIComponent(inventoryItemId)}/deactivate`,
    { method: 'POST' },
  )
}

export async function activateInventoryItem(
  tenantId: string,
  inventoryItemId: string,
): Promise<InventoryItem> {
  return apiRequest<InventoryItem>(
    tenantId,
    `/inventory/${encodeURIComponent(inventoryItemId)}/activate`,
    { method: 'POST' },
  )
}

export async function createInventoryItem(
  tenantId: string,
  input: CreateInventoryItemInput,
): Promise<InventoryItem> {
  return apiRequest<InventoryItem>(tenantId, '/inventory', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function createInventoryItemsBatch(
  tenantId: string,
  input: CreateInventoryItemsBatchInput,
): Promise<CreateInventoryItemsBatchResult> {
  return apiRequest<CreateInventoryItemsBatchResult>(tenantId, '/inventory/batch', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function updateInventoryItem(
  tenantId: string,
  input: UpdateInventoryItemInput,
): Promise<InventoryItem> {
  const { inventoryItemId, ...patch } = input
  return apiRequest<InventoryItem>(
    tenantId,
    `/inventory/${encodeURIComponent(inventoryItemId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
  )
}

export async function listSubstitutionLogs(
  tenantId: string,
  consultationId?: string,
): Promise<SubstitutionLogEntry[]> {
  const suffix = consultationId
    ? `?consultationId=${encodeURIComponent(consultationId)}`
    : ''
  return apiRequest<SubstitutionLogEntry[]>(
    tenantId,
    `/inventory/substitutions${suffix}`,
  )
}

export async function logMedicineSubstitution(
  tenantId: string,
  input: CreateSubstitutionLogEntryInput,
): Promise<SubstitutionLogEntry> {
  return apiRequest<SubstitutionLogEntry>(tenantId, '/inventory/substitutions', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function listReadyForDispensing(
  tenantId: string,
): Promise<DispensingJob[]> {
  return apiRequest<DispensingJob[]>(tenantId, '/billing/dispensing/ready')
}

export async function substituteDispenseItem(
  tenantId: string,
  input: SubstituteDispenseItemInput,
): Promise<{ consultation: ConsultationRecord; log: SubstitutionLogEntry }> {
  return apiRequest(tenantId, '/billing/dispensing/substitute', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

/**
 * API path defers stock deduction to finalizeDispenseAndBill (atomic with bill).
 * Returns consultation/queue context for the billing modal.
 */
export async function completeDispensing(
  tenantId: string,
  consultationId: string,
): Promise<CompleteDispensingResult> {
  const jobs = await listReadyForDispensing(tenantId)
  const job = jobs.find((entry) => entry.consultation.id === consultationId)
  if (!job) {
    throw new Error(`Consultation '${consultationId}' is not ready for dispensing`)
  }
  if (job.alreadyDispensed) {
    throw new Error('This consultation has already been dispensed')
  }
  return {
    consultation: job.consultation,
    queueEntry: job.queueEntry,
    deductions: [],
  }
}

export async function createBill(
  tenantId: string,
  input: CreateBillInput,
): Promise<BillRecord> {
  // Atomic dispense + bill on the API (stock deduction + Bill + queue COMPLETED).
  const result = await apiRequest<{
    bill: BillRecord
    deductions: CompleteDispensingResult['deductions']
  }>(tenantId, '/billing/finalize-dispense', {
    method: 'POST',
    body: JSON.stringify({
      consultationId: input.consultationId,
      consultationFee: input.consultationFee,
      procedureCharges: input.procedureCharges ?? 0,
      medicineSubtotal: input.medicineSubtotal,
      paymentStatus: input.paymentStatus,
      paymentMode: input.paymentMode,
      paidAmount: input.paidAmount ?? 0,
      ...(input.substitutions && input.substitutions.length > 0
        ? { substitutions: input.substitutions }
        : {}),
    }),
  })
  return result.bill
}

export async function listBills(
  tenantId: string,
  patientId?: string,
): Promise<BillRecord[]> {
  const suffix = patientId
    ? `?patientId=${encodeURIComponent(patientId)}`
    : ''
  return apiRequest<BillRecord[]>(tenantId, `/billing/bills${suffix}`)
}

export async function getClinicSummary(
  tenantId: string,
  period: ClinicSummaryPeriod,
): Promise<ClinicSummaryReport> {
  return apiRequest<ClinicSummaryReport>(
    tenantId,
    `/billing/summary?period=${encodeURIComponent(period)}`,
  )
}

export async function getClinicStaffSettings(
  tenantId: string,
): Promise<ClinicStaffSettings> {
  return apiRequest<ClinicStaffSettings>(tenantId, '/billing/staff-settings')
}

export async function updateClinicStaffSettings(
  tenantId: string,
  patch: Partial<Omit<ClinicStaffSettings, 'tenant_id'>>,
): Promise<ClinicStaffSettings> {
  return apiRequest<ClinicStaffSettings>(tenantId, '/billing/staff-settings', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}

export async function listClinicStaff(
  tenantId: string,
): Promise<ClinicStaffOverview> {
  return apiRequest<ClinicStaffOverview>(tenantId, '/staff')
}

export async function createClinicAssistant(
  tenantId: string,
  input: CreateClinicAssistantInput,
): Promise<ClinicStaffMember> {
  return apiRequest<ClinicStaffMember>(tenantId, '/staff/assistants', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function deactivateClinicAssistant(
  tenantId: string,
  userId: string,
): Promise<ClinicStaffMember> {
  return apiRequest<ClinicStaffMember>(
    tenantId,
    `/staff/${encodeURIComponent(userId)}/deactivate`,
    { method: 'POST' },
  )
}

export async function activateClinicAssistant(
  tenantId: string,
  userId: string,
): Promise<ClinicStaffMember> {
  return apiRequest<ClinicStaffMember>(
    tenantId,
    `/staff/${encodeURIComponent(userId)}/activate`,
    { method: 'POST' },
  )
}

export async function updateClinicAssistantRevenue(
  tenantId: string,
  userId: string,
  restrictRevenue: boolean,
): Promise<ClinicStaffMember> {
  return apiRequest<ClinicStaffMember>(
    tenantId,
    `/staff/${encodeURIComponent(userId)}/revenue-restriction`,
    {
      method: 'PATCH',
      body: JSON.stringify({ restrictRevenue }),
    },
  )
}

export async function updateClinicAssistant(
  tenantId: string,
  userId: string,
  input: UpdateClinicAssistantInput,
): Promise<ClinicStaffMember> {
  return apiRequest<ClinicStaffMember>(
    tenantId,
    `/staff/${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  )
}

export async function listSubscriptionPlans(
  tenantId: string,
): Promise<SubscriptionPlan[]> {
  return apiRequest<SubscriptionPlan[]>(tenantId, '/subscriptions/plans')
}

export async function getCurrentSubscription(
  tenantId: string,
): Promise<ClinicSubscription> {
  return apiRequest<ClinicSubscription>(tenantId, '/subscriptions/current')
}

export async function listSubscriptionPayments(
  tenantId: string,
): Promise<SubscriptionPayment[]> {
  return apiRequest<SubscriptionPayment[]>(tenantId, '/subscriptions/payments')
}

export async function listSubscriptionInvoices(
  tenantId: string,
): Promise<SubscriptionInvoice[]> {
  return apiRequest<SubscriptionInvoice[]>(tenantId, '/subscriptions/invoices')
}

export async function submitBankTransfer(
  tenantId: string,
  input: SubmitBankTransferInput,
): Promise<BankTransferSubmitResult> {
  return apiRequest<BankTransferSubmitResult>(
    tenantId,
    '/subscriptions/bank-transfer',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  )
}

export async function createSubscriptionCheckout(
  tenantId: string,
  input: CreateSubscriptionCheckoutInput,
): Promise<SubscriptionCheckoutResult> {
  return apiRequest<SubscriptionCheckoutResult>(
    tenantId,
    '/subscriptions/checkout',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  )
}

export async function listDrugCatalog(
  tenantId: string,
  query?: string,
): Promise<MasterDrugCatalogItem[]> {
  const suffix = query?.trim()
    ? `?q=${encodeURIComponent(query.trim())}`
    : ''
  return apiRequest<MasterDrugCatalogItem[]>(
    tenantId,
    `/inventory/drug-catalog${suffix}`,
  )
}

export async function importDrugCatalog(
  tenantId: string,
  input: ImportCatalogInput,
): Promise<ImportCatalogResult> {
  return apiRequest<ImportCatalogResult>(
    tenantId,
    '/inventory/drug-catalog/import',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  )
}

export async function exportTenantData(
  tenantId: string,
  format: TenantExportFormat,
  options?: { embed?: boolean },
): Promise<TenantExportFile> {
  const params = new URLSearchParams({ format })
  if (options?.embed) {
    params.set('embed', '1')
  }
  const path = `/governance/export?${params.toString()}`
  const buildExportInit = (config: ApiClinicConfig): RequestInit => ({
    headers: {
      Accept: '*/*',
      Authorization: `Bearer ${config.accessToken}`,
      'x-tenant-id': config.tenantId,
    },
  })

  let config = requireAuthConfig(tenantId)
  let response: Response
  try {
    response = await fetch(`${config.baseUrl}${path}`, buildExportInit(config))
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw error
    }
    throw new ApiError(0, 'Failed to fetch')
  }

  if (response.status === 401) {
    const refreshed = await tryRefreshSession()
    if (refreshed) {
      config = requireAuthConfig(tenantId)
      try {
        response = await fetch(
          `${config.baseUrl}${path}`,
          buildExportInit(config),
        )
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') {
          throw error
        }
        throw new ApiError(0, 'Failed to fetch')
      }
    } else {
      emitSessionExpired()
      const detail = await readFailedResponseDetail(response)
      throw new ApiError(401, detail || SESSION_EXPIRED_MESSAGE)
    }
  }

  if (!response.ok) {
    const detail = await readFailedResponseDetail(response)
    if (response.status === 401) {
      emitSessionExpired()
    }
    throw new ApiError(response.status, detail)
  }

  const disposition = response.headers.get('content-disposition') ?? ''
  const match = /filename="([^"]+)"/i.exec(disposition)
  const filename =
    match?.[1] ??
    `clinicpulse-export.${format === 'html' ? 'html' : format === 'pdf' ? 'pdf' : 'csv'}`
  const contentType =
    response.headers.get('content-type') ?? 'application/octet-stream'
  const blob = await response.blob()
  return { blob, filename, contentType }
}

export async function listAuditLogs(
  tenantId: string,
  take = 50,
): Promise<AuditLogEntry[]> {
  return apiRequest<AuditLogEntry[]>(
    tenantId,
    `/governance/audit-logs?take=${encodeURIComponent(String(take))}`,
  )
}

export type {
  AddToQueueInput,
  AppliedPrescriptionTemplate,
  CompleteDispensingResult,
  CreateBillInput,
  CreateInventoryItemInput,
  CreateInventoryItemsBatchInput,
  CreateInventoryItemsBatchResult,
  DispensingJob,
  LastPrescriptionSnapshot,
  PastPrescriptionSnapshot,
  RegisterPatientInput,
  SaveConsultationInput,
  SubstituteDispenseItemInput,
  UpdateInventoryItemInput,
  UpdatePatientInput,
} from '../types/clinicApi'

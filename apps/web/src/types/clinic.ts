export type UserRole = 'SUPER_ADMIN' | 'CLINIC_DOCTOR' | 'CLINIC_ASSISTANT'

export interface TenantClinic {
  id: string
  tenant_id: string
  name: string
  address: string
  phone: string
  slmcNumber: string
  defaultConsultationFee: number
}

/** Clinic/staff visibility settings (FR-1.3 / FR-7.3). */
export interface ClinicStaffSettings {
  tenant_id: string
  /** When true, CLINIC_ASSISTANT cannot see clinic revenue totals. */
  restrictAssistantRevenue: boolean
}

export interface ClinicStaffMember {
  id: string
  tenant_id: string | null
  email: string
  fullName: string
  role: UserRole
  /** When true, this assistant cannot see clinic revenue totals. */
  restrictRevenue: boolean
  isActive: boolean
  createdAt: string
}

export interface ClinicStaffOverview {
  members: ClinicStaffMember[]
  activeAssistants: number
  maxAssistantAccounts: number
}

export type CreateClinicAssistantInput = {
  fullName: string
  email: string
  password: string
}

export type UpdateClinicAssistantInput = {
  fullName?: string
  email?: string
}

export type ClinicSummaryPeriod = 'DAILY' | 'WEEKLY' | 'MONTHLY'

export interface ClinicSummaryMedicineStat {
  medicineName: string
  prescriptionCount: number
}

export interface ClinicSummaryAlertItem {
  id: string
  label: string
  detail: string
}

export interface ClinicSummaryReport {
  tenant_id: string
  period: ClinicSummaryPeriod
  periodStart: string
  periodEnd: string
  patientsSeen: number
  consultationRevenue: number
  medicineRevenue: number
  totalRevenue: number
  lowStockAlerts: ClinicSummaryAlertItem[]
  expiringSoonAlerts: ClinicSummaryAlertItem[]
  topMedicines: ClinicSummaryMedicineStat[]
}

export interface Vitals {
  bp: string
  pulse: number
  weightKg: number
  tempC: number
  bloodSugar: string
}

export interface VisitRecord {
  id: string
  tenant_id: string
  visitDate: string
  chiefComplaint: string
  diagnosis: string
  additionalDiagnoses: string[]
  clinicalNotes: string
  vitals: Vitals
  prescriptionsSummary: string[]
}

export interface Patient {
  id: string
  tenant_id: string
  clinicPatientCode: string
  fullName: string
  nic?: string
  dob?: string
  age: number
  gender: 'MALE' | 'FEMALE' | 'OTHER'
  phone: string
  address: string
  allergies: string[]
  chronicConditions: string[]
  /** Soft-archive flag; inactive patients are hidden from default directory/search. */
  isActive: boolean
  visitHistory: VisitRecord[]
}

export type QueueStatus =
  | 'WAITING'
  | 'IN_CONSULTATION'
  | 'READY_FOR_DISPENSING'
  | 'COMPLETED'
  | 'CANCELLED'

export type VisitType = 'WALK_IN' | 'APPOINTMENT'

export interface QueueEntry {
  id: string
  tenant_id: string
  patientId: string
  patient: Patient
  queueDate: string
  tokenNumber: string
  visitType: VisitType
  status: QueueStatus
  vitals: Vitals
  createdAt: string
}

export type DispenseSource = 'IN_HOUSE' | 'OUTSIDE_PHARMACY'

export type MealTiming = 'BEFORE_MEAL' | 'AFTER_MEAL' | 'WITH_MEAL' | 'ANY_TIME'

export type PrescriptionFrequency =
  | 'OD'
  | 'BD'
  | 'TDS'
  | 'QID'
  | 'NOCTE'
  | 'SOS'
  | 'CUSTOM'

export interface PrescriptionItem {
  id: string
  tenant_id: string
  medicineName: string
  genericName?: string
  strength?: string
  dosage: string
  frequency: PrescriptionFrequency
  customFrequency?: string
  durationDays: number
  mealTiming: MealTiming
  dispenseSource: DispenseSource
  quantityToDispense: number
  instructions?: string
}

export interface PrescriptionTemplate {
  id: string
  tenant_id: string
  name: string
  conditionTag: string
  defaultDiagnosis: string
  items: Omit<PrescriptionItem, 'id' | 'tenant_id'>[]
}

export interface ConsultationRecord {
  id: string
  tenant_id: string
  queueEntryId: string
  patientId: string
  doctorName: string
  slmcNumber: string
  createdAt: string
  chiefComplaint: string
  examinationNotes: string
  diagnosis: string
  additionalDiagnoses: string[]
  vitals: Vitals
  items: PrescriptionItem[]
  advice?: string
  followUpDate?: string
}

export type InventoryUnit =
  | 'BOX'
  | 'STRIP'
  | 'BOTTLE'
  | 'TABLET'
  | 'CAPSULE'
  | 'ML'
  | 'UNIT'

export interface InventoryItem {
  id: string
  tenant_id: string
  genericName: string
  brandName: string
  strength: string
  dosageForm: string
  batchNumber: string
  expiryDate: string
  packUnit: InventoryUnit
  looseUnit: InventoryUnit
  looseUnitsPerPack: number
  packQuantity: number
  looseStockQuantity: number
  reorderLevelLoose: number
  unitCostPerLoose: number
  sellingPricePerLoose: number
  /** Soft-archive flag; inactive batches are hidden from default list/dispense. */
  isActive: boolean
}

export interface SubstitutionLogEntry {
  id: string
  tenant_id: string
  consultationId: string
  originalMedicine: string
  substitutedMedicine: string
  reason: string
  substitutedByRole: UserRole
  createdAt: string
}

export type PaymentStatus = 'PAID' | 'PENDING' | 'PARTIAL'

export type PaymentMode = 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'LANKA_QR'

export interface BillRecord {
  id: string
  tenant_id: string
  consultationId: string
  patientId: string
  consultationFee: number
  procedureCharges: number
  medicineSubtotal: number
  totalAmount: number
  paymentStatus: PaymentStatus
  paymentMode: PaymentMode
  paidAmount: number
  createdAt: string
}

/** Platform subscription lifecycle (Task 5.1). */
export type SubscriptionStatus =
  | 'TRIAL'
  | 'ACTIVE'
  | 'GRACE_PERIOD'
  | 'EXPIRED'
  | 'SUSPENDED'

export type SubscriptionPlanCode = 'TRIAL' | 'BASIC_SOLO' | 'PRO_CLINIC'

export type SubscriptionPaymentMethod =
  | 'BANK_TRANSFER'
  | 'CARD_GATEWAY'
  | 'MANUAL_ADJUSTMENT'

export type SubscriptionPaymentStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'COMPLETED'
  | 'FAILED'

export type SubscriptionInvoiceType = 'INVOICE' | 'RECEIPT'

export interface SubscriptionPlan {
  id: string
  code: SubscriptionPlanCode | string
  name: string
  description?: string
  priceMonthly: number
  currency: string
  maxUsers?: number
  maxPatients?: number
  maxAssistantAccounts?: number
  trialDays: number
  sortOrder: number
  features: Record<string, unknown>
  isActive: boolean
}

export interface ClinicSubscription {
  id: string
  tenant_id: string
  status: SubscriptionStatus
  currentPeriodStart: string
  currentPeriodEnd: string
  trialEndsAt?: string
  gracePeriodEndsAt?: string
  suspendedAt?: string
  cancelledAt?: string
  gatewayCustomerId?: string
  gatewaySubscriptionId?: string
  plan: SubscriptionPlan
  writeAccessAllowed: boolean
}

export interface SubscriptionPayment {
  id: string
  tenant_id: string
  subscriptionId: string
  planId: string
  method: SubscriptionPaymentMethod
  status: SubscriptionPaymentStatus
  amount: number
  currency: string
  bankReference?: string
  slipUrl?: string
  payerNote?: string
  gatewayCheckoutId?: string
  gatewayPaymentId?: string
  reviewedAt?: string
  reviewNote?: string
  createdAt: string
}

export interface SubscriptionInvoiceLineItem {
  description: string
  quantity: number
  unitAmount: number
  total: number
}

export interface SubscriptionInvoice {
  id: string
  tenant_id: string
  subscriptionId: string
  paymentId?: string
  type: SubscriptionInvoiceType
  number: string
  amount: number
  currency: string
  issuedAt: string
  paidAt?: string
  lineItems: SubscriptionInvoiceLineItem[] | unknown
  notes?: string
}

export interface SubmitBankTransferInput {
  planCode: string
  amount: number
  bankReference: string
  slipUrl?: string
  payerNote?: string
}

export interface CreateSubscriptionCheckoutInput {
  planCode: string
  successUrl?: string
  cancelUrl?: string
}

export interface SubscriptionCheckoutResult {
  checkoutId: string
  checkoutUrl: string
  payment: SubscriptionPayment
  subscription: ClinicSubscription
}

export interface BankTransferSubmitResult {
  payment: SubscriptionPayment
  invoice: SubscriptionInvoice
  subscription: ClinicSubscription
}

/** SUPER_ADMIN metadata-only tenant directory row (no clinical notes). */
export interface TenantDirectoryEntry {
  tenant_id: string
  clinicName: string
  slug: string
  address: string
  phone: string
  slmcNumber: string
  defaultConsultationFee: number
  restrictAssistantRevenue: boolean
  isActive: boolean
  subscription: {
    id: string
    status: SubscriptionStatus
    planId: string
    planCode: string
    planName: string
    currentPeriodEnd: string
    trialEndsAt?: string
    gracePeriodEndsAt?: string
    suspendedAt?: string
  } | null
  aggregates: {
    patientCount: number
    visitCount: number
  }
}

export type CreateTenantInput = {
  clinicName: string
  address: string
  phone: string
  slmcNumber: string
  defaultConsultationFee?: number
  doctorFullName: string
  email: string
  password: string
}

export type UpdateTenantInput = {
  clinicName?: string
  address?: string
  phone?: string
  slmcNumber?: string
  defaultConsultationFee?: number
  restrictAssistantRevenue?: boolean
}

export interface ExtendTrialResult {
  tenant_id: string
  extendedByDays: number
  subscription: {
    id: string
    status: SubscriptionStatus
    trialEndsAt?: string
    currentPeriodEnd: string
    planCode: string
    planName: string
  }
}

export interface MasterDrugCatalogItem {
  id: string
  genericName: string
  brandName: string
  strength: string
  dosageForm: string
  packUnit: InventoryUnit
  looseUnit: InventoryUnit
  looseUnitsPerPack: number
  defaultReorderLevelLoose: number
  suggestedUnitCostPerLoose: number
  suggestedSellingPricePerLoose: number
  isActive: boolean
  catalogNote?: string
  createdAt: string
  updatedAt: string
}

export interface CreateDrugCatalogItemInput {
  genericName: string
  brandName: string
  strength: string
  dosageForm: string
  packUnit: InventoryUnit
  looseUnit: InventoryUnit
  looseUnitsPerPack: number
  defaultReorderLevelLoose?: number
  suggestedUnitCostPerLoose?: number
  suggestedSellingPricePerLoose?: number
  isActive?: boolean
  catalogNote?: string
}

export interface UpdateDrugCatalogItemInput {
  genericName?: string
  brandName?: string
  strength?: string
  dosageForm?: string
  packUnit?: InventoryUnit
  looseUnit?: InventoryUnit
  looseUnitsPerPack?: number
  defaultReorderLevelLoose?: number
  suggestedUnitCostPerLoose?: number
  suggestedSellingPricePerLoose?: number
  isActive?: boolean
  catalogNote?: string | null
}

export interface UpdateSubscriptionPlanInput {
  name?: string
  description?: string
  priceMonthly?: number
  currency?: string
  maxUsers?: number
  maxPatients?: number
  maxAssistantAccounts?: number
  trialDays?: number
  sortOrder?: number
  features?: Record<string, unknown>
  isActive?: boolean
}

export interface ImportCatalogInput {
  catalogItemIds: string[]
  batchNumber?: string
  expiryDate?: string
}

export interface ImportCatalogResult {
  tenant_id: string
  requested: number
  imported: number
  skipped: number
  failed: number
  createdInventoryIds: string[]
  skippedCatalogIds: string[]
  failedCatalogIds: string[]
  batchNumber: string
  expiryDate: string
}

export type TenantExportFormat = 'csv' | 'html' | 'pdf'

export type AuditAction =
  | 'VIEW_PATIENT'
  | 'UPDATE_PATIENT'
  | 'CREATE_PRESCRIPTION'
  | 'STOCK_ADJUSTMENT'
  | 'SUBSTITUTION'
  | 'EXPORT_DATA'
  | 'CREATE_STAFF'
  | 'DEACTIVATE_STAFF'
  | 'ACTIVATE_STAFF'

export interface AuditLogEntry {
  id: string
  tenant_id?: string | null
  actorUserId?: string
  actorRole?: UserRole
  action: AuditAction
  entityType: string
  entityId?: string
  metadata?: unknown
  ipAddress?: string
  createdAt: string
}

export interface TenantExportFile {
  blob: Blob
  filename: string
  contentType: string
}

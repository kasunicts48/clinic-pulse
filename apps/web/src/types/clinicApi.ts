import type {
  BillRecord,
  ConsultationRecord,
  InventoryItem,
  Patient,
  PaymentMode,
  PaymentStatus,
  PrescriptionItem,
  QueueEntry,
  SubstitutionLogEntry,
  UserRole,
  VisitType,
  Vitals,
} from './clinic'

export type PatientDirectoryPage = {
  items: Patient[]
  total: number
  page: number
  pageSize: number
}

export type PatientProfile = {
  patient: Patient
  todayQueueEntry: QueueEntry | null
  recentBills: BillRecord[]
}

export type RegisterPatientInput = Omit<
  Patient,
  'id' | 'tenant_id' | 'clinicPatientCode' | 'visitHistory' | 'isActive'
> & {
  clinicPatientCode?: string
  visitHistory?: Patient['visitHistory']
}

export type UpdatePatientInput = {
  fullName?: string
  nic?: string | null
  dob?: string | null
  age?: number
  gender?: Patient['gender']
  phone?: string
  address?: string
  allergies?: string[]
  chronicConditions?: string[]
}

export type AddToQueueInput = {
  patientId: string
  visitType: VisitType
  vitals?: Vitals
}

export type AppliedPrescriptionTemplate = {
  templateId: string
  name: string
  diagnosis: string
  items: PrescriptionItem[]
}

export type LastPrescriptionSnapshot = {
  patientId: string
  tenant_id: string
  visitDate: string
  diagnosis: string
  items: PrescriptionItem[]
}

/** Past consultation Rx for the repeat chooser (tenant-scoped). */
export type PastPrescriptionSnapshot = LastPrescriptionSnapshot & {
  id: string
}

export type SaveConsultationInput = {
  queueEntryId: string
  patientId: string
  doctorName: string
  slmcNumber: string
  chiefComplaint: string
  examinationNotes: string
  diagnosis: string
  additionalDiagnoses?: string[]
  vitals: Vitals
  items: PrescriptionItem[]
  advice?: string
  followUpDate?: string
}

export type CreateInventoryItemInput = Omit<
  InventoryItem,
  'id' | 'tenant_id' | 'packQuantity' | 'looseStockQuantity' | 'isActive'
> & {
  initialPackQuantity?: number
  initialLooseQuantity?: number
}

export type CreateInventoryItemsBatchInput = {
  items: CreateInventoryItemInput[]
}

export type CreateInventoryItemsBatchResult = {
  tenant_id: string
  created: number
  items: InventoryItem[]
}

export type UpdateInventoryItemInput = {
  inventoryItemId: string
  genericName?: string
  brandName?: string
  strength?: string
  dosageForm?: string
  batchNumber?: string
  expiryDate?: string
  reorderLevelLoose?: number
  unitCostPerLoose?: number
  sellingPricePerLoose?: number
  packsToAdd?: number
  looseDelta?: number
}

export type CreateSubstitutionLogEntryInput = {
  consultationId: string
  originalMedicine: string
  substitutedMedicine: string
  reason: string
  substitutedByRole: UserRole
}

export type FinalizeDispenseSubstitutionInput = {
  prescriptionItemId: string
  substitutedMedicineName: string
  substitutedGenericName?: string
  substitutedStrength?: string
  reason: string
  substitutedByRole: UserRole
}

export type CreateBillInput = {
  consultationId: string
  patientId: string
  consultationFee: number
  procedureCharges?: number
  medicineSubtotal: number
  paymentStatus?: PaymentStatus
  paymentMode: PaymentMode
  paidAmount?: number
  /** Applied atomically inside finalize-dispense when provided. */
  substitutions?: FinalizeDispenseSubstitutionInput[]
}

export type DispensingJob = {
  queueEntry: QueueEntry
  consultation: ConsultationRecord
  alreadyDispensed: boolean
}

export type DispenseSubstituteAction =
  | 'REPLACE_IN_STOCK'
  | 'MARK_OUTSIDE'
  | 'REMOVE'

export type SubstituteDispenseItemInput = {
  consultationId: string
  prescriptionItemId: string
  action: DispenseSubstituteAction
  substitutedMedicineName?: string
  substitutedGenericName?: string
  substitutedStrength?: string
  reason: string
  substitutedByRole: UserRole
}

export type CompleteDispensingResult = {
  consultation: ConsultationRecord
  queueEntry: QueueEntry
  deductions: Array<{
    medicineName: string
    inventoryItemId: string
    looseQuantity: number
    remainingLoose: number
  }>
}

export type { ConsultationRecord, SubstitutionLogEntry }

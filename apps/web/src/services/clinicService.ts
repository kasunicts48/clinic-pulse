/**
 * Clinic data access — API-only. All calls go to Nest (`apps/api`) / PostgreSQL.
 */
export {
  configureApiClinicService as configureClinicApi,
  getApiClinicConfig,
  getClinicProfile,
  searchPatients,
  listPatients,
  getPatient,
  getPatientProfile,
  registerPatient,
  updatePatient,
  deactivatePatient,
  activatePatient,
  getPatientVisitHistory,
  getTodayQueue,
  addToQueue,
  updateQueueStatus,
  updateQueueVitals,
  getPrescriptionTemplates,
  createPrescriptionTemplate,
  updatePrescriptionTemplate,
  deletePrescriptionTemplate,
  applyPrescriptionTemplate,
  getLastPrescriptionForPatient,
  listPatientPrescriptionHistory,
  saveConsultation,
  getConsultationByQueueEntry,
  listInventory,
  searchInventory,
  createInventoryItem,
  createInventoryItemsBatch,
  updateInventoryItem,
  deactivateInventoryItem,
  activateInventoryItem,
  listSubstitutionLogs,
  listReadyForDispensing,
  substituteDispenseItem,
  completeDispensing,
  createBill,
  listBills,
  getClinicSummary,
  getClinicStaffSettings,
  updateClinicStaffSettings,
  listClinicStaff,
  createClinicAssistant,
  deactivateClinicAssistant,
  activateClinicAssistant,
  updateClinicAssistant,
  updateClinicAssistantRevenue,
  listSubscriptionPlans,
  getCurrentSubscription,
  listSubscriptionPayments,
  listSubscriptionInvoices,
  submitBankTransfer,
  createSubscriptionCheckout,
  listDrugCatalog,
  importDrugCatalog,
  exportTenantData,
  listAuditLogs,
} from './apiClinicService'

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
  PatientDirectoryPage,
  PatientProfile,
  RegisterPatientInput,
  UpdatePatientInput,
  SaveConsultationInput,
  SubstituteDispenseItemInput,
  UpdateInventoryItemInput,
} from '../types/clinicApi'

import type { TenantExportFile } from '../types/clinic'

export function downloadTenantExport(file: TenantExportFile): void {
  const url = URL.createObjectURL(file.blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = file.filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

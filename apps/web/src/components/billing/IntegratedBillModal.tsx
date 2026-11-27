import { Printer, X } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import type {
  ConsultationRecord,
  InventoryItem,
  Patient,
  PaymentMode,
  PaymentStatus,
  PrescriptionItem,
  TenantClinic,
} from '../../types/clinic'
import { formatDiagnoses } from '../../utils/diagnoses'
import {
  paymentModeLabel,
  paymentStatusLabel,
} from '../../utils/displayLabels'
import { formatLkr } from '../../utils/inventoryStock'
import '../print/clinical-print.css'

export type BillMedicineLine = {
  prescriptionItemId: string
  label: string
  quantity: number
  unitPrice: number
  lineTotal: number
}

export type IntegratedBillDraft = {
  consultationFee: number
  procedureCharges: number
  medicineLines: BillMedicineLine[]
  medicineSubtotal: number
  totalAmount: number
  paymentStatus: PaymentStatus
  paymentMode: PaymentMode
  paidAmount: number
  balanceDue: number
}

export type IntegratedBillSubmitPayload = IntegratedBillDraft & {
  consultationId: string
  patientId: string
}

export interface IntegratedBillModalProps {
  open: boolean
  clinic: TenantClinic
  patient: Patient
  consultation: ConsultationRecord
  inventory: InventoryItem[]
  savedBillId?: string | null
  isSubmitting?: boolean
  /** When true, only Cash/Card can be queued offline. */
  isOffline?: boolean
  onClose: () => void
  onSubmit: (payload: IntegratedBillSubmitPayload) => void
}

const PAYMENT_MODES: { value: PaymentMode; label: string }[] = [
  { value: 'CASH', label: 'Cash' },
  { value: 'CARD', label: 'Card' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
  { value: 'LANKA_QR', label: 'LankaQR' },
]

function matchUnitPrice(
  inventory: InventoryItem[],
  item: PrescriptionItem,
): number {
  const brand = item.medicineName.trim().toLowerCase()
  const generic = (item.genericName ?? '').trim().toLowerCase()
  const stock = inventory.find((entry) => {
    const stockBrand = entry.brandName.toLowerCase()
    const stockGeneric = entry.genericName.toLowerCase()
    return (
      stockBrand === brand ||
      stockGeneric === brand ||
      (generic.length > 0 &&
        (stockGeneric === generic || stockBrand === generic))
    )
  })
  return stock?.sellingPricePerLoose ?? 0
}

export function buildInHouseMedicineLines(
  items: PrescriptionItem[],
  inventory: InventoryItem[],
): BillMedicineLine[] {
  return items
    .filter((item) => item.dispenseSource === 'IN_HOUSE')
    .map((item) => {
      const unitPrice = matchUnitPrice(inventory, item)
      const quantity = item.quantityToDispense
      return {
        prescriptionItemId: item.id,
        label: [item.medicineName, item.strength].filter(Boolean).join(' '),
        quantity,
        unitPrice,
        lineTotal: unitPrice * quantity,
      }
    })
}

export function derivePaymentStatus(
  totalAmount: number,
  paidAmount: number,
): PaymentStatus {
  if (paidAmount <= 0) {
    return 'PENDING'
  }
  if (paidAmount >= totalAmount) {
    return 'PAID'
  }
  return 'PARTIAL'
}

export function IntegratedBillModal({
  open,
  clinic,
  patient,
  consultation,
  inventory,
  savedBillId = null,
  isSubmitting = false,
  isOffline = false,
  onClose,
  onSubmit,
}: IntegratedBillModalProps) {
  const titleId = useId()
  const [consultationFee, setConsultationFee] = useState(
    String(clinic.defaultConsultationFee),
  )
  const [procedureCharges, setProcedureCharges] = useState('0')
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CASH')
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('PAID')
  const [paidAmount, setPaidAmount] = useState('0')

  const medicineLines = useMemo(
    () => buildInHouseMedicineLines(consultation.items, inventory),
    [consultation.items, inventory],
  )

  const medicineSubtotal = useMemo(
    () => medicineLines.reduce((sum, line) => sum + line.lineTotal, 0),
    [medicineLines],
  )

  const consultationFeeValue = Number(consultationFee) || 0
  const procedureChargesValue = Number(procedureCharges) || 0
  const totalAmount =
    consultationFeeValue + procedureChargesValue + medicineSubtotal
  const paidAmountValue = Number(paidAmount) || 0
  const balanceDue = Math.max(0, totalAmount - paidAmountValue)

  useEffect(() => {
    if (!open) {
      return
    }
    setConsultationFee(String(clinic.defaultConsultationFee))
    setProcedureCharges('0')
    setPaymentMode('CASH')
    setPaymentStatus('PAID')
    const initialTotal =
      clinic.defaultConsultationFee +
      buildInHouseMedicineLines(consultation.items, inventory).reduce(
        (sum, line) => sum + line.lineTotal,
        0,
      )
    setPaidAmount(String(initialTotal))
  }, [open, clinic.defaultConsultationFee, consultation.id, consultation.items, inventory])

  useEffect(() => {
    if (!open) {
      return
    }
    if (paymentStatus === 'PAID') {
      setPaidAmount(String(totalAmount))
    } else if (paymentStatus === 'PENDING') {
      setPaidAmount('0')
    }
  }, [open, paymentStatus, totalAmount])

  useEffect(() => {
    if (!open) {
      return
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) {
    return null
  }

  const fieldClass =
    'w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20'

  const handleStatusChange = (status: PaymentStatus) => {
    setPaymentStatus(status)
    if (status === 'PAID') {
      setPaidAmount(String(totalAmount))
    } else if (status === 'PENDING') {
      setPaidAmount('0')
    } else {
      const half = Math.round((totalAmount / 2) * 100) / 100
      setPaidAmount(String(half))
    }
  }

  const handlePaidAmountChange = (raw: string) => {
    setPaidAmount(raw)
    setPaymentStatus(derivePaymentStatus(totalAmount, Number(raw) || 0))
  }

  const draft: IntegratedBillDraft = {
    consultationFee: consultationFeeValue,
    procedureCharges: procedureChargesValue,
    medicineLines,
    medicineSubtotal,
    totalAmount,
    paymentStatus,
    paymentMode,
    paidAmount: paidAmountValue,
    balanceDue,
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="clinical-print-no-print absolute inset-0 bg-ink/40"
        aria-label="Close bill modal"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex max-h-[min(94vh,52rem)] w-full max-w-3xl flex-col overflow-hidden rounded-[1.25rem] border border-border bg-surface shadow-xl"
      >
        <div className="clinical-print-no-print flex items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div>
            <h2 id={titleId} className="text-base font-semibold text-ink">
              Integrated bill
            </h2>
            <p className="text-sm text-muted">
              Consultation + procedures + in-house medicines
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-surface-muted"
            aria-label="Close"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="clinical-print-no-print flex-1 space-y-4 overflow-y-auto px-4 py-4">
          <div className="rounded-md border border-border bg-canvas px-3 py-2 text-sm text-ink-secondary">
            <p className="font-medium text-ink">{patient.fullName}</p>
            <p className="text-sm text-muted">
              {patient.clinicPatientCode} ·{' '}
              {formatDiagnoses(
                consultation.diagnosis,
                consultation.additionalDiagnoses,
              ) || 'No diagnosis'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-ink-secondary">
              Consultation fee (Rs.)
              <input
                type="number"
                min={0}
                step="1"
                value={consultationFee}
                onChange={(event) => setConsultationFee(event.target.value)}
                className={`mt-1 ${fieldClass}`}
              />
              <span className="mt-1 block text-xs text-muted">
                Default clinic fee: {formatLkr(clinic.defaultConsultationFee)}
              </span>
            </label>
            <label className="text-xs font-medium text-ink-secondary">
              Procedure charges (Rs.)
              <input
                type="number"
                min={0}
                step="1"
                value={procedureCharges}
                onChange={(event) => setProcedureCharges(event.target.value)}
                className={`mt-1 ${fieldClass}`}
              />
            </label>
          </div>

          <div className="rounded-md border border-border">
            <div className="border-b border-border bg-canvas px-3 py-2 text-xs font-semibold tracking-wide text-muted uppercase">
              In-house medicines
            </div>
            {medicineLines.length === 0 ? (
              <p className="px-3 py-4 text-sm text-muted">
                No in-house medicines on this consultation.
              </p>
            ) : (
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-border text-xs text-muted">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Item</th>
                    <th className="px-3 py-2 font-semibold">Qty</th>
                    <th className="px-3 py-2 font-semibold">Unit</th>
                    <th className="px-3 py-2 font-semibold">Line</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {medicineLines.map((line) => (
                    <tr key={line.prescriptionItemId}>
                      <td className="px-3 py-2 text-ink">{line.label}</td>
                      <td className="px-3 py-2 tabular-nums">{line.quantity}</td>
                      <td className="px-3 py-2 tabular-nums">
                        {formatLkr(line.unitPrice)}
                      </td>
                      <td className="px-3 py-2 tabular-nums font-medium">
                        {formatLkr(line.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="border-t border-border px-3 py-2 text-right text-sm">
              Medicine subtotal:{' '}
              <span className="font-semibold">{formatLkr(medicineSubtotal)}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="text-xs font-medium text-ink-secondary">
              Payment status
              <select
                value={paymentStatus}
                onChange={(event) =>
                  handleStatusChange(event.target.value as PaymentStatus)
                }
                className={`mt-1 ${fieldClass}`}
              >
                <option value="PAID">PAID</option>
                <option value="PENDING">PENDING</option>
                <option value="PARTIAL">PARTIAL</option>
              </select>
            </label>
            <label className="text-xs font-medium text-ink-secondary">
              Payment mode
              <select
                value={paymentMode}
                onChange={(event) =>
                  setPaymentMode(event.target.value as PaymentMode)
                }
                className={`mt-1 ${fieldClass}`}
              >
                {PAYMENT_MODES.map((mode) => {
                  const offlineBlocked =
                    isOffline &&
                    (mode.value === 'BANK_TRANSFER' || mode.value === 'LANKA_QR')
                  return (
                    <option
                      key={mode.value}
                      value={mode.value}
                      disabled={offlineBlocked}
                    >
                      {mode.label}
                      {offlineBlocked ? ' (online only)' : ''}
                    </option>
                  )
                })}
              </select>
              {isOffline ? (
                <span className="mt-1 block text-[11px] font-normal text-muted">
                  Offline: Cash and Card can be queued. Bank transfer and LankaQR
                  need a connection.
                </span>
              ) : null}
            </label>
            <label className="text-xs font-medium text-ink-secondary">
              Paid amount (Rs.)
              <input
                type="number"
                min={0}
                step="1"
                value={paidAmount}
                onChange={(event) => handlePaidAmountChange(event.target.value)}
                className={`mt-1 ${fieldClass}`}
              />
            </label>
          </div>

          <div className="rounded-md border border-accent bg-accent px-3 py-3 text-white">
            <div className="flex flex-wrap items-end justify-between gap-2 text-sm">
              <div className="space-y-1 text-white/80">
                <p>Consultation: {formatLkr(consultationFeeValue)}</p>
                <p>Procedures: {formatLkr(procedureChargesValue)}</p>
                <p>Medicines: {formatLkr(medicineSubtotal)}</p>
              </div>
              <div className="text-right">
                <p className="text-xs tracking-wide text-white/70 uppercase">
                  Total
                </p>
                <p className="text-xl font-semibold tabular-nums">
                  {formatLkr(totalAmount)}
                </p>
                <p className="text-xs text-white/70">
                  Balance due: {formatLkr(balanceDue)} ·{' '}
                  {paymentStatusLabel(paymentStatus)}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="clinical-print-no-print border-t border-border px-4 py-2 text-xs text-muted">
          Receipt preview — use Print receipt for a clean itemized printout
        </div>
        <div className="max-h-56 overflow-y-auto bg-surface-muted p-3">
          <article
            className="clinical-print-sheet mx-auto max-w-md bg-surface p-4 text-black shadow-sm"
            data-paper="A5"
          >
            <header className="border-b border-black pb-2 text-center">
              <h3 className="text-sm font-bold uppercase">{clinic.name}</h3>
              <p className="text-xs">{clinic.address}</p>
              <p className="text-xs">
                Tel: {clinic.phone} · SLMC: {clinic.slmcNumber}
              </p>
              <p className="mt-1 text-xs font-semibold tracking-wide uppercase">
                Itemized Receipt
              </p>
            </header>
            <div className="mt-2 space-y-1 text-xs">
              <p>
                <span className="font-semibold">Patient:</span> {patient.fullName} (
                {patient.clinicPatientCode})
              </p>
              <p>
                <span className="font-semibold">Date:</span>{' '}
                {new Date().toLocaleString()}
              </p>
              <p>
                <span className="font-semibold">Bill ID:</span>{' '}
                {savedBillId ?? 'DRAFT'}
              </p>
            </div>
            <table className="mt-3 w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black">
                  <th className="py-1 font-semibold">Description</th>
                  <th className="py-1 font-semibold">Qty</th>
                  <th className="py-1 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-border-strong">
                  <td className="py-1">Consultation fee</td>
                  <td className="py-1">1</td>
                  <td className="py-1 text-right tabular-nums">
                    {formatLkr(consultationFeeValue)}
                  </td>
                </tr>
                {procedureChargesValue > 0 ? (
                  <tr className="border-b border-border-strong">
                    <td className="py-1">Procedure charges</td>
                    <td className="py-1">1</td>
                    <td className="py-1 text-right tabular-nums">
                      {formatLkr(procedureChargesValue)}
                    </td>
                  </tr>
                ) : null}
                {medicineLines.map((line) => (
                  <tr
                    key={line.prescriptionItemId}
                    className="border-b border-border-strong"
                  >
                    <td className="py-1">{line.label}</td>
                    <td className="py-1 tabular-nums">{line.quantity}</td>
                    <td className="py-1 text-right tabular-nums">
                      {formatLkr(line.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 space-y-1 text-xs">
              <p className="flex justify-between font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{formatLkr(totalAmount)}</span>
              </p>
              <p className="flex justify-between">
                <span>Paid ({paymentModeLabel(paymentMode)})</span>
                <span className="tabular-nums">{formatLkr(paidAmountValue)}</span>
              </p>
              <p className="flex justify-between">
                <span>Balance / Status</span>
                <span className="tabular-nums">
                  {formatLkr(balanceDue)} · {paymentStatusLabel(paymentStatus)}
                </span>
              </p>
            </div>
            <p className="mt-4 text-center text-xs">Thank you — ClinicPulse</p>
          </article>
        </div>

        <div className="clinical-print-no-print flex flex-wrap gap-2 border-t border-border px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-border-strong bg-surface px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-canvas"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-canvas"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print receipt
          </button>
          <button
            type="button"
            disabled={
              isSubmitting ||
              (isOffline &&
                paymentMode !== 'CASH' &&
                paymentMode !== 'CARD')
            }
            onClick={() => {
              if (
                isOffline &&
                paymentMode !== 'CASH' &&
                paymentMode !== 'CARD'
              ) {
                return
              }
              onSubmit({
                ...draft,
                consultationId: consultation.id,
                patientId: patient.id,
              })
            }}
            className="ml-auto rounded-md border border-accent bg-accent px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Saving bill…' : 'Save bill'}
          </button>
        </div>
      </div>
    </div>
  )
}

import { Printer, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import type {
  Patient,
  PrescriptionItem,
  TenantClinic,
} from '../../types/clinic'
import { formatDiagnoses } from '../../utils/diagnoses'
import './clinical-print.css'

export type ClinicalPrintDocument = 'PRESCRIPTION' | 'MC' | 'REFERRAL'
export type ClinicalPrintPaper = 'A5' | 'A4' | 'THERMAL'

export interface ClinicalPrintModalProps {
  open: boolean
  onClose: () => void
  clinic: TenantClinic
  patient: Patient
  doctorName: string
  doctorSlmcNumber: string
  diagnosis: string
  additionalDiagnoses?: string[]
  advice?: string
  chiefComplaint?: string
  examinationNotes?: string
  items: PrescriptionItem[]
  documentDate?: string
}

const PAPER_LABELS: Record<ClinicalPrintPaper, string> = {
  A5: 'A5',
  A4: 'A4',
  THERMAL: 'Thermal',
}

const DOC_LABELS: Record<ClinicalPrintDocument, string> = {
  PRESCRIPTION: 'Prescription',
  MC: 'Medical certificate',
  REFERRAL: 'Specialist referral',
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10)
}

function formatMealTiming(value: PrescriptionItem['mealTiming']): string {
  switch (value) {
    case 'BEFORE_MEAL':
      return 'before meal'
    case 'AFTER_MEAL':
      return 'after meal'
    case 'WITH_MEAL':
      return 'with meal'
    case 'ANY_TIME':
      return 'any time'
  }
}

function ClinicLetterhead({ clinic }: { clinic: TenantClinic }) {
  return (
    <header className="border-b border-black pb-2 text-center">
      <h1 className="text-base font-bold tracking-tight text-black uppercase">
        {clinic.name}
      </h1>
      <p className="clinical-print-thermal-compact text-xs text-black">
        {clinic.address}
      </p>
      <p className="clinical-print-thermal-compact text-xs text-black">
        Tel: {clinic.phone} · SLMC No: {clinic.slmcNumber}
      </p>
    </header>
  )
}

function PatientBlock({
  patient,
  documentDate,
}: {
  patient: Patient
  documentDate: string
}) {
  return (
    <div className="clinical-print-thermal-compact mt-3 grid gap-1 text-xs text-black sm:grid-cols-2">
      <p>
        <span className="font-semibold">Patient:</span> {patient.fullName}
      </p>
      <p>
        <span className="font-semibold">Date:</span> {documentDate}
      </p>
      <p>
        <span className="font-semibold">Age / Sex:</span> {patient.age}y /{' '}
        {patient.gender}
      </p>
      <p>
        <span className="font-semibold">Clinic ID:</span> {patient.clinicPatientCode}
      </p>
      <p>
        <span className="font-semibold">NIC:</span> {patient.nic ?? '—'}
      </p>
      <p>
        <span className="font-semibold">Phone:</span> {patient.phone}
      </p>
    </div>
  )
}

function SignatureBlock({
  doctorName,
  doctorSlmcNumber,
}: {
  doctorName: string
  doctorSlmcNumber: string
}) {
  return (
    <div className="mt-8 flex justify-end">
      <div className="w-48 text-center text-xs text-black">
        <div className="mb-10 border-b border-black" />
        <p className="font-semibold">{doctorName}</p>
        <p>SLMC: {doctorSlmcNumber}</p>
        <p>Signature / Stamp</p>
      </div>
    </div>
  )
}

export function ClinicalPrintModal({
  open,
  onClose,
  clinic,
  patient,
  doctorName,
  doctorSlmcNumber,
  diagnosis,
  additionalDiagnoses = [],
  advice = '',
  chiefComplaint = '',
  examinationNotes = '',
  items,
  documentDate = todayIsoDate(),
}: ClinicalPrintModalProps) {
  const titleId = useId()
  const diagnosisLine = formatDiagnoses(diagnosis, additionalDiagnoses)
  const [documentType, setDocumentType] =
    useState<ClinicalPrintDocument>('PRESCRIPTION')
  const [paper, setPaper] = useState<ClinicalPrintPaper>('A5')
  const [restDays, setRestDays] = useState('2')
  const [fitnessStatement, setFitnessStatement] = useState(
    'unfit for work / school due to the above condition',
  )
  const [referralSpecialty, setReferralSpecialty] = useState('General Medicine')
  const [referredDoctor, setReferredDoctor] = useState('')
  const [referralReason, setReferralReason] = useState('')

  useEffect(() => {
    if (!open) {
      return
    }
    setDocumentType('PRESCRIPTION')
    setPaper('A5')
    setRestDays('2')
    setFitnessStatement(
      'unfit for work / school due to the above condition',
    )
    setReferralSpecialty('General Medicine')
    setReferredDoctor('')
    setReferralReason(
      diagnosisLine
        ? `Kindly review for further management of ${diagnosisLine}.`
        : 'Kindly review for further specialist management.',
    )
  }, [open, diagnosisLine, patient.id])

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

  const handlePrint = () => {
    window.print()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="clinical-print-no-print absolute inset-0 bg-ink/40"
        aria-label="Close print modal"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex max-h-[min(94vh,56rem)] w-full max-w-4xl flex-col overflow-hidden rounded-[1.25rem] border border-border bg-surface-muted shadow-xl"
      >
        <div className="clinical-print-no-print flex items-start justify-between gap-3 border-b border-border bg-surface px-4 py-3">
          <div>
            <h2 id={titleId} className="text-base font-semibold text-ink">
              Clinical print
            </h2>
            <p className="text-xs text-muted">
              Prescription · MC · Referral · A5 / A4 / thermal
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

        <div className="clinical-print-no-print flex flex-wrap items-center gap-2 border-b border-border bg-surface px-4 py-2">
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Document type">
            {(Object.keys(DOC_LABELS) as ClinicalPrintDocument[]).map((doc) => (
              <button
                key={doc}
                type="button"
                role="tab"
                aria-selected={documentType === doc}
                onClick={() => setDocumentType(doc)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition duration-150 active:scale-[0.98] ${
                  documentType === doc
                    ? 'cp-chip-active !rounded-md !px-2.5 !py-1.5 !text-xs'
                    : 'cp-chip !rounded-md !px-2.5 !py-1.5 !text-xs'
                }`}
              >
                {DOC_LABELS[doc]}
              </button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-muted">
              Paper
              <select
                value={paper}
                onChange={(event) =>
                  setPaper(event.target.value as ClinicalPrintPaper)
                }
                className="rounded border border-border-strong bg-surface px-2 py-1 text-xs"
              >
                {(Object.keys(PAPER_LABELS) as ClinicalPrintPaper[]).map(
                  (size) => (
                    <option key={size} value={size}>
                      {PAPER_LABELS[size]}
                    </option>
                  ),
                )}
              </select>
            </label>
            <button
              type="button"
              onClick={handlePrint}
              className="cp-btn-primary !px-3 !py-1.5 !text-xs"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print
            </button>
          </div>
        </div>

        {(documentType === 'MC' || documentType === 'REFERRAL') && (
          <div className="clinical-print-no-print grid gap-2 border-b border-border bg-surface px-4 py-3 sm:grid-cols-2">
            {documentType === 'MC' ? (
              <>
                <label className="text-xs text-muted">
                  Rest / excuse days
                  <input
                    type="number"
                    min={1}
                    value={restDays}
                    onChange={(event) => setRestDays(event.target.value)}
                    className="mt-1 w-full rounded border border-border-strong px-2 py-1.5 text-sm"
                  />
                </label>
                <label className="text-xs text-muted">
                  Fitness statement
                  <input
                    value={fitnessStatement}
                    onChange={(event) => setFitnessStatement(event.target.value)}
                    className="mt-1 w-full rounded border border-border-strong px-2 py-1.5 text-sm"
                  />
                </label>
              </>
            ) : (
              <>
                <label className="text-xs text-muted">
                  Referred specialty
                  <input
                    value={referralSpecialty}
                    onChange={(event) => setReferralSpecialty(event.target.value)}
                    className="mt-1 w-full rounded border border-border-strong px-2 py-1.5 text-sm"
                  />
                </label>
                <label className="text-xs text-muted">
                  Referred doctor (optional)
                  <input
                    value={referredDoctor}
                    onChange={(event) => setReferredDoctor(event.target.value)}
                    className="mt-1 w-full rounded border border-border-strong px-2 py-1.5 text-sm"
                    placeholder="Dr. …"
                  />
                </label>
                <label className="text-xs text-muted sm:col-span-2">
                  Reason for referral
                  <textarea
                    rows={2}
                    value={referralReason}
                    onChange={(event) => setReferralReason(event.target.value)}
                    className="mt-1 w-full rounded border border-border-strong px-2 py-1.5 text-sm"
                  />
                </label>
              </>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto bg-surface-muted/70 p-4">
          <article
            className="clinical-print-sheet mx-auto max-w-3xl bg-surface p-6 text-black shadow-sm"
            data-paper={paper}
          >
            <ClinicLetterhead clinic={clinic} />

            {documentType === 'PRESCRIPTION' ? (
              <div className="clinical-print-thermal-compact mt-3 space-y-3 text-sm text-black">
                <h2 className="text-center text-sm font-bold tracking-wide uppercase">
                  Prescription
                </h2>
                <PatientBlock patient={patient} documentDate={documentDate} />
                <p>
                  <span className="font-semibold">Diagnosis:</span>{' '}
                  {diagnosisLine || '—'}
                </p>
                <div>
                  <p className="mb-1 font-semibold">Rx</p>
                  {items.length === 0 ? (
                    <p className="text-xs">No medicines prescribed.</p>
                  ) : (
                    <ol className="list-decimal space-y-2 pl-5 text-xs">
                      {items.map((item) => (
                        <li key={item.id}>
                          <span className="font-semibold">
                            {item.medicineName}
                            {item.strength ? ` ${item.strength}` : ''}
                          </span>
                          {item.genericName ? (
                            <span> ({item.genericName})</span>
                          ) : null}
                          <br />
                          {item.dosage} · {item.frequency}
                          {item.frequency === 'CUSTOM' && item.customFrequency
                            ? ` (${item.customFrequency})`
                            : ''}{' '}
                          · {item.durationDays} day
                          {item.durationDays === 1 ? '' : 's'} ·{' '}
                          {formatMealTiming(item.mealTiming)} · Qty{' '}
                          {item.quantityToDispense}
                          <br />
                          <span className="font-semibold">
                            [
                            {item.dispenseSource === 'IN_HOUSE'
                              ? 'In-house'
                              : 'Outside pharmacy'}
                            ]
                          </span>
                          {item.instructions ? (
                            <>
                              <br />
                              <span>Note: {item.instructions}</span>
                            </>
                          ) : null}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
                {advice ? (
                  <p>
                    <span className="font-semibold">Advice:</span> {advice}
                  </p>
                ) : null}
                <SignatureBlock
                  doctorName={doctorName}
                  doctorSlmcNumber={doctorSlmcNumber}
                />
              </div>
            ) : null}

            {documentType === 'MC' ? (
              <div className="clinical-print-thermal-compact mt-3 space-y-3 text-sm text-black">
                <h2 className="text-center text-sm font-bold tracking-wide uppercase">
                  Medical Certificate
                </h2>
                <PatientBlock patient={patient} documentDate={documentDate} />
                <p>
                  This is to certify that{' '}
                  <strong>{patient.fullName}</strong>
                  {patient.nic ? (
                    <>
                      , NIC <strong>{patient.nic}</strong>
                    </>
                  ) : null}
                  , aged <strong>{patient.age}</strong> years, was examined at{' '}
                  <strong>{clinic.name}</strong> on{' '}
                  <strong>{documentDate}</strong>.
                </p>
                <p>
                  <span className="font-semibold">Diagnosis:</span>{' '}
                  {diagnosisLine || 'As clinically assessed'}
                </p>
                <p>
                  In my opinion, the above-named person is{' '}
                  <strong>{fitnessStatement}</strong> and is advised rest /
                  excuse from duties for <strong>{restDays || '—'}</strong> day
                  {(Number(restDays) || 0) === 1 ? '' : 's'} from the date of
                  examination.
                </p>
                <SignatureBlock
                  doctorName={doctorName}
                  doctorSlmcNumber={doctorSlmcNumber}
                />
              </div>
            ) : null}

            {documentType === 'REFERRAL' ? (
              <div className="clinical-print-thermal-compact mt-3 space-y-3 text-sm text-black">
                <h2 className="text-center text-sm font-bold tracking-wide uppercase">
                  Specialist Referral Letter
                </h2>
                <PatientBlock patient={patient} documentDate={documentDate} />
                <p>
                  <span className="font-semibold">To:</span>{' '}
                  {referredDoctor
                    ? `${referredDoctor} (${referralSpecialty})`
                    : referralSpecialty}
                </p>
                <p>Dear Doctor,</p>
                <p>
                  I am referring <strong>{patient.fullName}</strong> (
                  {patient.age}y, {patient.gender}
                  {patient.nic ? `, NIC ${patient.nic}` : ''}) for your kind
                  opinion and further management.
                </p>
                <p>
                  <span className="font-semibold">Chief complaint:</span>{' '}
                  {chiefComplaint || '—'}
                </p>
                <p>
                  <span className="font-semibold">Clinical findings:</span>{' '}
                  {examinationNotes || '—'}
                </p>
                <p>
                  <span className="font-semibold">Diagnosis:</span>{' '}
                  {diagnosisLine || '—'}
                </p>
                <p>
                  <span className="font-semibold">Reason for referral:</span>{' '}
                  {referralReason || '—'}
                </p>
                {patient.allergies.length > 0 ? (
                  <p>
                    <span className="font-semibold">Allergies:</span>{' '}
                    {patient.allergies.join(', ')}
                  </p>
                ) : null}
                {patient.chronicConditions.length > 0 ? (
                  <p>
                    <span className="font-semibold">Chronic conditions:</span>{' '}
                    {patient.chronicConditions.join(', ')}
                  </p>
                ) : null}
                <p>Thank you for your assistance.</p>
                <SignatureBlock
                  doctorName={doctorName}
                  doctorSlmcNumber={doctorSlmcNumber}
                />
              </div>
            ) : null}
          </article>
        </div>
      </div>
    </div>
  )
}

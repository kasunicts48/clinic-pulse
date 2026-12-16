import { Calculator } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import type { PrescriptionFrequency, PrescriptionItem } from '../../types/clinic'

export type PediatricDoseBasis = 'MG_PER_KG_PER_DOSE' | 'MG_PER_KG_PER_DAY'

export type PediatricFormulation =
  | 'SUSPENSION_MG_PER_5ML'
  | 'TABLET_MG_PER_TAB'

export type PediatricDoseFrequency = Extract<
  PrescriptionFrequency,
  'BD' | 'TDS' | 'QID'
>

export type PediatricDoseResult = {
  mgPerDose: number
  dosesPerDay: number
  mgPerDay: number
  unitAmount: number
  unitLabel: 'ml' | 'tab'
  dosageLabel: string
}

export type PediatricPrescriptionDraft = Omit<
  PrescriptionItem,
  'id' | 'tenant_id'
>

export interface PediatricDoseHelperProps {
  initialWeightKg?: number
  patientAgeYears?: number
  onApplyToPrescription: (draft: PediatricPrescriptionDraft) => void
}

const FREQUENCIES: PediatricDoseFrequency[] = ['BD', 'TDS', 'QID']

export function dosesPerDayForFrequency(frequency: PediatricDoseFrequency): number {
  switch (frequency) {
    case 'BD':
      return 2
    case 'TDS':
      return 3
    case 'QID':
      return 4
  }
}

export function calculatePediatricDose(input: {
  weightKg: number
  dosePerKg: number
  basis: PediatricDoseBasis
  frequency: PediatricDoseFrequency
  formulation: PediatricFormulation
  strengthMg: number
}): PediatricDoseResult | null {
  const { weightKg, dosePerKg, basis, frequency, formulation, strengthMg } = input
  if (
    !(weightKg > 0) ||
    !(dosePerKg > 0) ||
    !(strengthMg > 0) ||
    !Number.isFinite(weightKg) ||
    !Number.isFinite(dosePerKg) ||
    !Number.isFinite(strengthMg)
  ) {
    return null
  }

  const dosesPerDay = dosesPerDayForFrequency(frequency)
  const mgPerDose =
    basis === 'MG_PER_KG_PER_DOSE'
      ? weightKg * dosePerKg
      : (weightKg * dosePerKg) / dosesPerDay
  const mgPerDay = mgPerDose * dosesPerDay

  if (formulation === 'SUSPENSION_MG_PER_5ML') {
    const mlPerDose = (mgPerDose / strengthMg) * 5
    const roundedMl = roundDose(mlPerDose, 1)
    return {
      mgPerDose: roundDose(mgPerDose, 1),
      dosesPerDay,
      mgPerDay: roundDose(mgPerDay, 1),
      unitAmount: roundedMl,
      unitLabel: 'ml',
      dosageLabel: `${formatNumber(roundedMl)} ml`,
    }
  }

  const tabsPerDose = mgPerDose / strengthMg
  const roundedTabs = roundDose(tabsPerDose, 2)
  return {
    mgPerDose: roundDose(mgPerDose, 1),
    dosesPerDay,
    mgPerDay: roundDose(mgPerDay, 1),
    unitAmount: roundedTabs,
    unitLabel: 'tab',
    dosageLabel: formatTabletDose(roundedTabs),
  }
}

function roundDose(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '')
}

function formatTabletDose(tabs: number): string {
  if (tabs <= 0) {
    return '0 tab'
  }
  if (Math.abs(tabs - 0.25) < 0.02) {
    return '1/4 tab'
  }
  if (Math.abs(tabs - 0.5) < 0.02) {
    return '1/2 tab'
  }
  if (Math.abs(tabs - 0.75) < 0.02) {
    return '3/4 tab'
  }
  if (Math.abs(tabs - 1) < 0.02) {
    return '1 tab'
  }
  if (Math.abs(tabs - 1.5) < 0.02) {
    return '1.5 tab'
  }
  return `${formatNumber(tabs)} tab`
}

function estimateQuantity(
  unitAmount: number,
  frequency: PediatricDoseFrequency,
  durationDays: number,
): number {
  const perDay = unitAmount * dosesPerDayForFrequency(frequency)
  return Math.max(1, Math.ceil(perDay * Math.max(durationDays, 1)))
}

export function PediatricDoseHelper({
  initialWeightKg = 0,
  patientAgeYears,
  onApplyToPrescription,
}: PediatricDoseHelperProps) {
  const formId = useId()
  const [weightKg, setWeightKg] = useState(
    initialWeightKg > 0 ? String(initialWeightKg) : '',
  )
  const [medicineName, setMedicineName] = useState('Paracetamol suspension')
  const [genericName, setGenericName] = useState('Paracetamol')
  const [basis, setBasis] = useState<PediatricDoseBasis>('MG_PER_KG_PER_DOSE')
  const [dosePerKg, setDosePerKg] = useState('15')
  const [formulation, setFormulation] =
    useState<PediatricFormulation>('SUSPENSION_MG_PER_5ML')
  const [strengthMg, setStrengthMg] = useState('120')
  const [frequency, setFrequency] = useState<PediatricDoseFrequency>('TDS')
  const [durationDays, setDurationDays] = useState('3')

  useEffect(() => {
    if (initialWeightKg > 0) {
      setWeightKg(String(initialWeightKg))
    }
  }, [initialWeightKg])

  const result = useMemo(
    () =>
      calculatePediatricDose({
        weightKg: Number(weightKg),
        dosePerKg: Number(dosePerKg),
        basis,
        frequency,
        formulation,
        strengthMg: Number(strengthMg),
      }),
    [weightKg, dosePerKg, basis, frequency, formulation, strengthMg],
  )

  const fieldClass =
    'w-full rounded-md border border-border-strong bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20'

  const strengthLabel =
    formulation === 'SUSPENSION_MG_PER_5ML' ? 'mg / 5 ml' : 'mg / tab'

  const handleApply = () => {
    if (!result || !medicineName.trim()) {
      return
    }
    const days = Math.max(1, Number(durationDays) || 1)
    const strengthText =
      formulation === 'SUSPENSION_MG_PER_5ML'
        ? `${formatNumber(Number(strengthMg))} mg/5 ml`
        : `${formatNumber(Number(strengthMg))} mg/tab`

    onApplyToPrescription({
      medicineName: medicineName.trim(),
      genericName: genericName.trim() || undefined,
      strength: strengthText,
      dosage: result.dosageLabel,
      frequency,
      durationDays: days,
      mealTiming: 'AFTER_MEAL',
      dispenseSource: 'IN_HOUSE',
      quantityToDispense: estimateQuantity(result.unitAmount, frequency, days),
      instructions: `Pediatric calc: ${formatNumber(Number(dosePerKg))} ${
        basis === 'MG_PER_KG_PER_DOSE' ? 'mg/kg/dose' : 'mg/kg/day'
      } · ${formatNumber(result.mgPerDose)} mg/dose · wt ${formatNumber(Number(weightKg))} kg`,
    })
  }

  return (
    <section
      className="rounded-lg border border-border bg-surface shadow-sm"
      aria-label="Pediatric dose helper"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border cp-section-chrome">
        <div>
          <h2 className="inline-flex items-center gap-1.5 text-base font-semibold text-ink">
            <Calculator className="h-4 w-4 text-muted" aria-hidden="true" />
            Pediatric dose helper
          </h2>
          <p className="text-sm text-muted">
            Weight-based mg/kg calculator · apply straight into the prescription
            {typeof patientAgeYears === 'number'
              ? ` · patient age ${patientAgeYears}y`
              : ''}
          </p>
        </div>
      </div>

      <div className="space-y-3 cp-section-chrome">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div>
            <label
              htmlFor={`${formId}-weight`}
              className="mb-1 block text-sm font-medium text-muted"
            >
              Weight (kg)
            </label>
            <input
              id={`${formId}-weight`}
              type="number"
              min={0.5}
              step={0.1}
              value={weightKg}
              onChange={(event) => setWeightKg(event.target.value)}
              placeholder="e.g. 12.5"
              className={fieldClass}
            />
          </div>
          <div>
            <label
              htmlFor={`${formId}-basis`}
              className="mb-1 block text-sm font-medium text-muted"
            >
              Dose basis
            </label>
            <select
              id={`${formId}-basis`}
              value={basis}
              onChange={(event) =>
                setBasis(event.target.value as PediatricDoseBasis)
              }
              className={fieldClass}
            >
              <option value="MG_PER_KG_PER_DOSE">mg/kg/dose</option>
              <option value="MG_PER_KG_PER_DAY">mg/kg/day</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${formId}-dose-per-kg`}
              className="mb-1 block text-sm font-medium text-muted"
            >
              {basis === 'MG_PER_KG_PER_DOSE' ? 'mg/kg/dose' : 'mg/kg/day'}
            </label>
            <input
              id={`${formId}-dose-per-kg`}
              type="number"
              min={0.1}
              step={0.1}
              value={dosePerKg}
              onChange={(event) => setDosePerKg(event.target.value)}
              className={fieldClass}
            />
          </div>
          <div>
            <label
              htmlFor={`${formId}-frequency`}
              className="mb-1 block text-sm font-medium text-muted"
            >
              Frequency
            </label>
            <select
              id={`${formId}-frequency`}
              value={frequency}
              onChange={(event) =>
                setFrequency(event.target.value as PediatricDoseFrequency)
              }
              className={fieldClass}
            >
              {FREQUENCIES.map((freq) => (
                <option key={freq} value={freq}>
                  {freq}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${formId}-medicine`}
              className="mb-1 block text-sm font-medium text-muted"
            >
              Medicine
            </label>
            <input
              id={`${formId}-medicine`}
              value={medicineName}
              onChange={(event) => setMedicineName(event.target.value)}
              className={fieldClass}
            />
          </div>
          <div>
            <label
              htmlFor={`${formId}-generic`}
              className="mb-1 block text-sm font-medium text-muted"
            >
              Generic
            </label>
            <input
              id={`${formId}-generic`}
              value={genericName}
              onChange={(event) => setGenericName(event.target.value)}
              className={fieldClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="col-span-2">
            <label
              htmlFor={`${formId}-formulation`}
              className="mb-1 block text-sm font-medium text-muted"
            >
              Formulation strength
            </label>
            <select
              id={`${formId}-formulation`}
              value={formulation}
              onChange={(event) => {
                const next = event.target.value as PediatricFormulation
                setFormulation(next)
                setStrengthMg(next === 'SUSPENSION_MG_PER_5ML' ? '120' : '250')
              }}
              className={fieldClass}
            >
              <option value="SUSPENSION_MG_PER_5ML">Suspension (mg/5 ml)</option>
              <option value="TABLET_MG_PER_TAB">Tablet (mg/tab)</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${formId}-strength`}
              className="mb-1 block text-sm font-medium text-muted"
            >
              Strength ({strengthLabel})
            </label>
            <input
              id={`${formId}-strength`}
              type="number"
              min={1}
              step={1}
              value={strengthMg}
              onChange={(event) => setStrengthMg(event.target.value)}
              className={fieldClass}
            />
          </div>
          <div>
            <label
              htmlFor={`${formId}-duration`}
              className="mb-1 block text-sm font-medium text-muted"
            >
              Duration (days)
            </label>
            <input
              id={`${formId}-duration`}
              type="number"
              min={1}
              value={durationDays}
              onChange={(event) => setDurationDays(event.target.value)}
              className={fieldClass}
            />
          </div>
        </div>

        <div className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2">
          {result ? (
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs font-medium text-sky-800">mg / dose</dt>
                <dd className="font-semibold text-sky-950 tabular-nums">
                  {formatNumber(result.mgPerDose)} mg
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-sky-800">
                  Approx. {result.unitLabel} / dose
                </dt>
                <dd className="font-semibold text-sky-950 tabular-nums">
                  {result.dosageLabel}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-sky-800">mg / day</dt>
                <dd className="font-semibold text-sky-950 tabular-nums">
                  {formatNumber(result.mgPerDay)} mg
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-sky-800">Doses / day</dt>
                <dd className="font-semibold text-sky-950 tabular-nums">
                  {result.dosesPerDay} ({frequency})
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-xs text-sky-900">
              Enter weight, mg/kg, and strength to calculate the dose.
            </p>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={!result || !medicineName.trim()}
            onClick={handleApply}
            className="rounded-md border border-accent bg-accent px-3.5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:border-border-strong disabled:bg-surface-muted"
          >
            Apply to prescription
          </button>
        </div>
      </div>
    </section>
  )
}

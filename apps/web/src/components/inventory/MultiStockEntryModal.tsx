import { Plus, Trash2, X } from 'lucide-react'
import {
  useEffect,
  useId,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { SuggestCombobox } from '../ui/SuggestCombobox'
import type { InventoryUnit } from '../../types/clinic'
import type { CreateInventoryItemInput } from '../../types/clinicApi'
import { formatUnitLabel } from '../../utils/inventoryStock'
import {
  brandSuggestOptions,
  dosageFormSuggestOptions,
  findMedicineByBrand,
  findMedicinesByGeneric,
  formatStrength,
  genericSuggestOptions,
  parseStrength,
  type StockMedicineSuggestion,
} from '../../utils/stockSuggestions'
import { StrengthAmountUnitField } from './StrengthAmountUnitField'

export interface MultiStockEntryModalProps {
  open: boolean
  medicineSuggestions?: StockMedicineSuggestion[]
  isSubmitting?: boolean
  onClose: () => void
  onSubmit: (items: CreateInventoryItemInput[]) => void
}

type StockRowDraft = {
  key: string
  brandName: string
  genericName: string
  strengthAmount: string
  strengthUnit: string
  dosageForm: string
  batchNumber: string
  expiryDate: string
  packUnit: InventoryUnit
  looseUnit: InventoryUnit
  looseUnitsPerPack: string
  packs: string
  loose: string
  unitCostPerLoose: string
  sellingPricePerLoose: string
  reorderLevelLoose: string
}

type RowErrors = Partial<Record<keyof StockRowDraft, string>> & {
  form?: string
}

const PACK_UNITS: InventoryUnit[] = ['BOX', 'STRIP', 'BOTTLE']
const LOOSE_UNITS: InventoryUnit[] = ['TABLET', 'CAPSULE', 'ML', 'UNIT']

function createEmptyRow(): StockRowDraft {
  return {
    key: crypto.randomUUID(),
    brandName: '',
    genericName: '',
    strengthAmount: '',
    strengthUnit: 'mg',
    dosageForm: 'Tablet',
    batchNumber: '',
    expiryDate: '',
    packUnit: 'BOX',
    looseUnit: 'TABLET',
    looseUnitsPerPack: '10',
    packs: '0',
    loose: '0',
    unitCostPerLoose: '',
    sellingPricePerLoose: '',
    reorderLevelLoose: '50',
  }
}

function validateRow(
  row: StockRowDraft,
  allRows: StockRowDraft[],
): RowErrors {
  const errors: RowErrors = {}
  if (!row.brandName.trim()) {
    errors.brandName = 'Required'
  }
  if (!row.genericName.trim()) {
    errors.genericName = 'Required'
  }
  if (!row.strengthAmount.trim()) {
    errors.strengthAmount = 'Required'
  }
  if (!row.strengthUnit.trim()) {
    errors.strengthUnit = 'Required'
  }
  if (!row.dosageForm.trim()) {
    errors.dosageForm = 'Required'
  }
  if (!row.batchNumber.trim()) {
    errors.batchNumber = 'Required'
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.expiryDate)) {
    errors.expiryDate = 'Use YYYY-MM-DD'
  }

  const perPack = Number(row.looseUnitsPerPack)
  if (!Number.isInteger(perPack) || perPack < 1) {
    errors.looseUnitsPerPack = 'Must be ≥ 1'
  }

  const packs = Number(row.packs)
  const loose = Number(row.loose)
  if (!Number.isFinite(packs) || packs < 0 || !Number.isInteger(packs)) {
    errors.packs = 'Invalid'
  }
  if (!Number.isFinite(loose) || loose < 0 || !Number.isInteger(loose)) {
    errors.loose = 'Invalid'
  }
  if (
    Number.isFinite(packs) &&
    Number.isFinite(loose) &&
    packs <= 0 &&
    loose <= 0
  ) {
    errors.form = 'Add packs and/or loose qty'
  }

  const cost = Number(row.unitCostPerLoose)
  const sell = Number(row.sellingPricePerLoose)
  if (!Number.isFinite(cost) || cost < 0) {
    errors.unitCostPerLoose = 'Invalid'
  }
  if (!Number.isFinite(sell) || sell < 0) {
    errors.sellingPricePerLoose = 'Invalid'
  }

  const reorder = Number(row.reorderLevelLoose)
  if (!Number.isFinite(reorder) || reorder < 0 || !Number.isInteger(reorder)) {
    errors.reorderLevelLoose = 'Invalid'
  }

  const brandKey = row.brandName.trim().toLowerCase()
  const batchKey = row.batchNumber.trim().toLowerCase()
  if (brandKey && batchKey) {
    const duplicate = allRows.some(
      (other) =>
        other.key !== row.key &&
        other.brandName.trim().toLowerCase() === brandKey &&
        other.batchNumber.trim().toLowerCase() === batchKey,
    )
    if (duplicate) {
      errors.batchNumber = 'Duplicate brand/batch in list'
    }
  }

  return errors
}

function rowToInput(row: StockRowDraft): CreateInventoryItemInput {
  return {
    brandName: row.brandName.trim(),
    genericName: row.genericName.trim(),
    strength: formatStrength(row.strengthAmount, row.strengthUnit),
    dosageForm: row.dosageForm.trim(),
    batchNumber: row.batchNumber.trim(),
    expiryDate: row.expiryDate,
    packUnit: row.packUnit,
    looseUnit: row.looseUnit,
    looseUnitsPerPack: Number(row.looseUnitsPerPack),
    reorderLevelLoose: Number(row.reorderLevelLoose),
    unitCostPerLoose: Number(row.unitCostPerLoose),
    sellingPricePerLoose: Number(row.sellingPricePerLoose),
    initialPackQuantity: Number(row.packs) || 0,
    initialLooseQuantity: Number(row.loose) || 0,
  }
}

const inputClass = 'cp-input min-h-9 px-2 py-1.5 text-sm'
const labelClass =
  'mb-1 block h-4 truncate whitespace-nowrap text-[11px] font-medium text-muted'

export function MultiStockEntryModal({
  open,
  medicineSuggestions = [],
  isSubmitting = false,
  onClose,
  onSubmit,
}: MultiStockEntryModalProps) {
  const titleId = useId()
  const [rows, setRows] = useState<StockRowDraft[]>([createEmptyRow()])
  const [rowErrors, setRowErrors] = useState<Record<string, RowErrors>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const brandOptions = useMemo(
    () => brandSuggestOptions(medicineSuggestions),
    [medicineSuggestions],
  )
  const genericOptions = useMemo(
    () => genericSuggestOptions(medicineSuggestions),
    [medicineSuggestions],
  )
  const dosageFormOptions = useMemo(
    () => dosageFormSuggestOptions(medicineSuggestions),
    [medicineSuggestions],
  )

  useEffect(() => {
    if (!open) {
      return
    }
    setRows([createEmptyRow(), createEmptyRow()])
    setRowErrors({})
    setFormError(null)
  }, [open])

  useEffect(() => {
    if (!open) {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, isSubmitting, onClose])

  if (!open) {
    return null
  }

  const updateRow = (key: string, patch: Partial<StockRowDraft>) => {
    setRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    )
  }

  const removeRow = (key: string) => {
    setRows((prev) => {
      if (prev.length <= 1) {
        return [createEmptyRow()]
      }
      return prev.filter((row) => row.key !== key)
    })
    setRowErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const nextErrors: Record<string, RowErrors> = {}
    let hasError = false
    for (const row of rows) {
      const errors = validateRow(row, rows)
      if (Object.keys(errors).length > 0) {
        nextErrors[row.key] = errors
        hasError = true
      }
    }
    setRowErrors(nextErrors)
    if (hasError) {
      setFormError('Fix highlighted row errors before saving.')
      return
    }
    setFormError(null)
    onSubmit(rows.map(rowToInput))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label="Close multi stock entry"
        disabled={isSubmitting}
        onClick={() => {
          if (!isSubmitting) {
            onClose()
          }
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex max-h-[94vh] w-full max-w-6xl flex-col rounded-t-2xl border border-border bg-surface shadow-xl sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <div>
            <h2 id={titleId} className="text-base font-semibold text-ink">
              Add multiple stock items
            </h2>
            <p className="text-sm text-muted">
              Enter several batches, then save once — all rows commit together
            </p>
          </div>
          <button
            type="button"
            className="cp-btn-ghost"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
          noValidate
        >
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3 sm:px-5">
            {rows.map((row, index) => {
              const errors = rowErrors[row.key] ?? {}
              return (
                <div
                  key={row.key}
                  className="rounded-xl border border-border bg-canvas/40 p-3"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold tracking-wide text-muted uppercase">
                      Row {index + 1}
                    </p>
                    <button
                      type="button"
                      className="cp-btn-danger px-2.5"
                      disabled={isSubmitting || rows.length <= 1}
                      onClick={() => removeRow(row.key)}
                      aria-label={`Remove row ${index + 1}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-6">
                    <Field
                      label="Brand / medicine"
                      error={errors.brandName}
                      className="col-span-2"
                    >
                      <SuggestCombobox
                        value={row.brandName}
                        options={brandOptions}
                        disabled={isSubmitting}
                        inputClassName={inputClass}
                        placeholder="Type or pick brand…"
                        onChange={(brandName) =>
                          updateRow(row.key, { brandName })
                        }
                        onSelectOption={(option) => {
                          const match = findMedicineByBrand(
                            medicineSuggestions,
                            option.value,
                          )
                          if (!match) {
                            return
                          }
                          const strengthParts = parseStrength(match.strength)
                          updateRow(row.key, {
                            brandName: match.brandName,
                            genericName: match.genericName || row.genericName,
                            strengthAmount:
                              strengthParts.amount || row.strengthAmount,
                            strengthUnit:
                              strengthParts.unit || row.strengthUnit,
                            dosageForm: match.dosageForm || row.dosageForm,
                          })
                        }}
                      />
                    </Field>
                    <Field
                      label="Generic"
                      error={errors.genericName}
                      className="col-span-2"
                    >
                      <SuggestCombobox
                        value={row.genericName}
                        options={genericOptions}
                        disabled={isSubmitting}
                        inputClassName={inputClass}
                        placeholder="Type or pick generic…"
                        onChange={(genericName) =>
                          updateRow(row.key, { genericName })
                        }
                        onSelectOption={(option) => {
                          const matches = findMedicinesByGeneric(
                            medicineSuggestions,
                            option.value,
                          )
                          if (matches.length === 1) {
                            const match = matches[0]
                            const strengthParts = parseStrength(match.strength)
                            updateRow(row.key, {
                              genericName: match.genericName,
                              brandName: row.brandName || match.brandName,
                              strengthAmount:
                                row.strengthAmount || strengthParts.amount,
                              strengthUnit: row.strengthAmount
                                ? row.strengthUnit
                                : strengthParts.unit,
                              dosageForm: match.dosageForm || row.dosageForm,
                            })
                          }
                        }}
                      />
                    </Field>
                    <Field
                      label="Strength"
                      error={errors.strengthAmount || errors.strengthUnit}
                    >
                      <StrengthAmountUnitField
                        amount={row.strengthAmount}
                        unit={row.strengthUnit}
                        disabled={isSubmitting}
                        inputClassName={inputClass}
                        onChange={({ amount, unit }) =>
                          updateRow(row.key, {
                            strengthAmount: amount,
                            strengthUnit: unit,
                          })
                        }
                      />
                    </Field>
                    <Field label="Form" error={errors.dosageForm}>
                      <SuggestCombobox
                        value={row.dosageForm}
                        options={dosageFormOptions}
                        disabled={isSubmitting}
                        inputClassName={inputClass}
                        placeholder="Tablet / Capsule…"
                        onChange={(dosageForm) =>
                          updateRow(row.key, { dosageForm })
                        }
                      />
                    </Field>
                    <Field label="Batch" error={errors.batchNumber}>
                      <input
                        value={row.batchNumber}
                        onChange={(event) =>
                          updateRow(row.key, {
                            batchNumber: event.target.value,
                          })
                        }
                        className={inputClass}
                        disabled={isSubmitting}
                      />
                    </Field>
                    <Field label="Expiry" error={errors.expiryDate}>
                      <input
                        type="date"
                        value={row.expiryDate}
                        onChange={(event) =>
                          updateRow(row.key, { expiryDate: event.target.value })
                        }
                        className={inputClass}
                        disabled={isSubmitting}
                      />
                    </Field>
                    <Field label="Pack unit">
                      <select
                        value={row.packUnit}
                        onChange={(event) =>
                          updateRow(row.key, {
                            packUnit: event.target.value as InventoryUnit,
                          })
                        }
                        className={inputClass}
                        disabled={isSubmitting}
                      >
                        {PACK_UNITS.map((unit) => (
                          <option key={unit} value={unit}>
                            {formatUnitLabel(unit)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Loose unit">
                      <select
                        value={row.looseUnit}
                        onChange={(event) =>
                          updateRow(row.key, {
                            looseUnit: event.target.value as InventoryUnit,
                          })
                        }
                        className={inputClass}
                        disabled={isSubmitting}
                      >
                        {LOOSE_UNITS.map((unit) => (
                          <option key={unit} value={unit}>
                            {formatUnitLabel(unit)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Loose / pack" error={errors.looseUnitsPerPack}>
                      <input
                        type="number"
                        min={1}
                        value={row.looseUnitsPerPack}
                        onChange={(event) =>
                          updateRow(row.key, {
                            looseUnitsPerPack: event.target.value,
                          })
                        }
                        className={inputClass}
                        disabled={isSubmitting}
                      />
                    </Field>
                    <Field label="Packs" error={errors.packs}>
                      <input
                        type="number"
                        min={0}
                        value={row.packs}
                        onChange={(event) =>
                          updateRow(row.key, { packs: event.target.value })
                        }
                        className={inputClass}
                        disabled={isSubmitting}
                      />
                    </Field>
                    <Field label="Loose qty" error={errors.loose}>
                      <input
                        type="number"
                        min={0}
                        value={row.loose}
                        onChange={(event) =>
                          updateRow(row.key, { loose: event.target.value })
                        }
                        className={inputClass}
                        disabled={isSubmitting}
                      />
                    </Field>
                    <Field label="Reorder">
                      <input
                        type="number"
                        min={0}
                        value={row.reorderLevelLoose}
                        onChange={(event) =>
                          updateRow(row.key, {
                            reorderLevelLoose: event.target.value,
                          })
                        }
                        className={inputClass}
                        disabled={isSubmitting}
                      />
                    </Field>
                    <Field label="Unit cost" error={errors.unitCostPerLoose}>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={row.unitCostPerLoose}
                        onChange={(event) =>
                          updateRow(row.key, {
                            unitCostPerLoose: event.target.value,
                          })
                        }
                        className={inputClass}
                        disabled={isSubmitting}
                      />
                    </Field>
                    <Field
                      label="Selling price"
                      error={errors.sellingPricePerLoose}
                    >
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={row.sellingPricePerLoose}
                        onChange={(event) =>
                          updateRow(row.key, {
                            sellingPricePerLoose: event.target.value,
                          })
                        }
                        className={inputClass}
                        disabled={isSubmitting}
                      />
                    </Field>
                  </div>
                  {errors.form ? (
                    <p className="mt-2 text-xs text-red-700" role="alert">
                      {errors.form}
                    </p>
                  ) : null}
                </div>
              )
            })}
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <button
                type="button"
                className="cp-btn"
                disabled={isSubmitting || rows.length >= 50}
                onClick={() => setRows((prev) => [...prev, createEmptyRow()])}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add row
              </button>
              {formError ? (
                <p className="mt-1 text-xs text-red-700" role="alert">
                  {formError}
                </p>
              ) : (
                <p className="mt-1 text-xs text-muted">
                  {rows.length} row{rows.length === 1 ? '' : 's'} · max 50
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="cp-btn"
                disabled={isSubmitting}
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="cp-btn-primary"
                disabled={isSubmitting}
              >
                {isSubmitting
                  ? 'Saving…'
                  : `Save ${rows.length} item${rows.length === 1 ? '' : 's'}`}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  )
}

function Field({
  label,
  error,
  className = '',
  children,
}: {
  label: string
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className={labelClass}>{label}</p>
      {children}
      {error ? (
        <p className="mt-0.5 text-[11px] text-red-700">{error}</p>
      ) : (
        <p className="mt-0.5 h-4 text-[11px]">&nbsp;</p>
      )}
    </div>
  )
}

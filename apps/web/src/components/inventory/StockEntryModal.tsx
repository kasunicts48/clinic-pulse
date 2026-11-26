import { X } from 'lucide-react'
import {
  useEffect,
  useId,
  useMemo,
  useState,
  type FormEvent,
} from 'react'
import { useConfirm } from '../../hooks/useConfirm'
import { SuggestCombobox } from '../ui/SuggestCombobox'
import type { InventoryItem, InventoryUnit } from '../../types/clinic'
import { convertPacksToLooseUnits } from '../../utils/inventoryStock'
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

export type StockEntryMode = 'create' | 'edit'

export type StockEntryPayload = {
  mode: StockEntryMode
  inventoryItemId?: string
  genericName: string
  brandName: string
  strength: string
  dosageForm: string
  batchNumber: string
  expiryDate: string
  packUnit: InventoryUnit
  looseUnit: InventoryUnit
  looseUnitsPerPack: number
  packsDelta: number
  looseDelta: number
  unitCostPerLoose: number
  sellingPricePerLoose: number
  reorderLevelLoose: number
}

export interface StockEntryModalProps {
  open: boolean
  mode: StockEntryMode
  item?: InventoryItem | null
  medicineSuggestions?: StockMedicineSuggestion[]
  isSubmitting?: boolean
  onClose: () => void
  onSubmit: (payload: StockEntryPayload) => void
}

const PACK_UNITS: InventoryUnit[] = ['BOX', 'STRIP', 'BOTTLE']
const LOOSE_UNITS: InventoryUnit[] = ['TABLET', 'CAPSULE', 'ML', 'UNIT']

const EMPTY_FORM = {
  genericName: '',
  brandName: '',
  strengthAmount: '',
  strengthUnit: 'mg',
  dosageForm: 'Tablet',
  batchNumber: '',
  expiryDate: '',
  packUnit: 'BOX' as InventoryUnit,
  looseUnit: 'TABLET' as InventoryUnit,
  looseUnitsPerPack: '10',
  packsDelta: '0',
  looseDelta: '0',
  unitCostPerLoose: '',
  sellingPricePerLoose: '',
  reorderLevelLoose: '50',
}

export function StockEntryModal({
  open,
  mode,
  item = null,
  medicineSuggestions = [],
  isSubmitting = false,
  onClose,
  onSubmit,
}: StockEntryModalProps) {
  const confirm = useConfirm()
  const titleId = useId()
  const genericId = useId()
  const brandId = useId()
  const strengthId = useId()
  const formId = useId()
  const [form, setForm] = useState(EMPTY_FORM)
  const [error, setError] = useState<string | null>(null)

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
    setError(null)
    if (mode === 'edit' && item) {
      const strengthParts = parseStrength(item.strength)
      setForm({
        genericName: item.genericName,
        brandName: item.brandName,
        strengthAmount: strengthParts.amount,
        strengthUnit: strengthParts.unit,
        dosageForm: item.dosageForm,
        batchNumber: item.batchNumber,
        expiryDate: item.expiryDate,
        packUnit: item.packUnit,
        looseUnit: item.looseUnit,
        looseUnitsPerPack: String(item.looseUnitsPerPack),
        packsDelta: '0',
        looseDelta: '0',
        unitCostPerLoose: String(item.unitCostPerLoose),
        sellingPricePerLoose: String(item.sellingPricePerLoose),
        reorderLevelLoose: String(item.reorderLevelLoose),
      })
      return
    }
    setForm(EMPTY_FORM)
  }, [open, mode, item])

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

  const previewLooseFromPacks = useMemo(() => {
    const packs = Number(form.packsDelta)
    const perPack = Number(form.looseUnitsPerPack)
    if (!(packs > 0) || !(perPack > 0)) {
      return 0
    }
    return convertPacksToLooseUnits(packs, perPack)
  }, [form.packsDelta, form.looseUnitsPerPack])

  if (!open) {
    return null
  }

  const fieldClass = 'cp-input'

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void (async () => {
      const looseUnitsPerPack = Number(form.looseUnitsPerPack)
      const packsDelta = Number(form.packsDelta)
      const looseDelta = Number(form.looseDelta)
      const unitCostPerLoose = Number(form.unitCostPerLoose)
      const sellingPricePerLoose = Number(form.sellingPricePerLoose)
      const reorderLevelLoose = Number(form.reorderLevelLoose)

      if (!form.genericName.trim() || !form.brandName.trim()) {
        setError('Generic and brand names are required.')
        return
      }
      if (!form.strengthAmount.trim()) {
        setError('Strength amount is required.')
        return
      }
      if (!form.batchNumber.trim() || !form.expiryDate) {
        setError('Batch number and expiry date are required.')
        return
      }
      if (!(looseUnitsPerPack > 0)) {
        setError('Loose units per pack must be greater than 0.')
        return
      }
      if (mode === 'create' && packsDelta <= 0 && looseDelta <= 0) {
        setError('Add stock via packs and/or loose units.')
        return
      }
      if (
        !Number.isFinite(unitCostPerLoose) ||
        !Number.isFinite(sellingPricePerLoose) ||
        unitCostPerLoose < 0 ||
        sellingPricePerLoose < 0
      ) {
        setError('Enter valid cost and selling prices.')
        return
      }

      const safeLooseDelta = Number.isFinite(looseDelta) ? looseDelta : 0
      if (mode === 'edit' && safeLooseDelta < 0) {
        const ok = await confirm({
          title: 'Reduce stock?',
          description: `Remove ${Math.abs(safeLooseDelta)} loose unit(s) from ${form.brandName.trim() || 'this batch'}. Confirm only if this adjustment is intentional.`,
          confirmLabel: 'Reduce stock',
          tone: 'danger',
        })
        if (!ok) return
      }

      setError(null)
      onSubmit({
        mode,
        inventoryItemId: item?.id,
        genericName: form.genericName.trim(),
        brandName: form.brandName.trim(),
        strength: formatStrength(form.strengthAmount, form.strengthUnit),
        dosageForm: form.dosageForm.trim(),
        batchNumber: form.batchNumber.trim(),
        expiryDate: form.expiryDate,
        packUnit: form.packUnit,
        looseUnit: form.looseUnit,
        looseUnitsPerPack,
        packsDelta: Number.isFinite(packsDelta) ? packsDelta : 0,
        looseDelta: safeLooseDelta,
        unitCostPerLoose,
        sellingPricePerLoose,
        reorderLevelLoose: Number.isFinite(reorderLevelLoose)
          ? reorderLevelLoose
          : 0,
      })
    })()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label="Close stock entry modal"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex max-h-[min(92vh,44rem)] w-full max-w-2xl flex-col overflow-hidden rounded-[1.25rem] border border-border bg-surface shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div>
            <h2 id={titleId} className="text-base font-semibold text-ink">
              {mode === 'create' ? 'Add stock item' : 'Edit / adjust stock'}
            </h2>
            <p className="text-sm text-muted">
              Bulk packs × units/pack, or direct loose adjustments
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

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label
                htmlFor={genericId}
                className="text-sm font-medium text-ink-secondary"
              >
                Generic name
                <SuggestCombobox
                  id={genericId}
                  value={form.genericName}
                  options={genericOptions}
                  disabled={isSubmitting}
                  className="mt-1"
                  inputClassName={fieldClass}
                  placeholder="Type or pick generic…"
                  onChange={(genericName) =>
                    setForm((prev) => ({ ...prev, genericName }))
                  }
                  onSelectOption={(option) => {
                    const matches = findMedicinesByGeneric(
                      medicineSuggestions,
                      option.value,
                    )
                    if (matches.length === 1) {
                      const match = matches[0]
                      const strengthParts = parseStrength(match.strength)
                      setForm((prev) => ({
                        ...prev,
                        genericName: match.genericName,
                        brandName: prev.brandName || match.brandName,
                        strengthAmount:
                          prev.strengthAmount || strengthParts.amount,
                        strengthUnit: prev.strengthAmount
                          ? prev.strengthUnit
                          : strengthParts.unit,
                        dosageForm: match.dosageForm || prev.dosageForm,
                      }))
                    }
                  }}
                />
              </label>
              <label
                htmlFor={brandId}
                className="text-sm font-medium text-ink-secondary"
              >
                Brand name
                <SuggestCombobox
                  id={brandId}
                  value={form.brandName}
                  options={brandOptions}
                  disabled={isSubmitting}
                  className="mt-1"
                  inputClassName={fieldClass}
                  placeholder="Type or pick brand…"
                  onChange={(brandName) =>
                    setForm((prev) => ({ ...prev, brandName }))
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
                    setForm((prev) => ({
                      ...prev,
                      brandName: match.brandName,
                      genericName: match.genericName || prev.genericName,
                      strengthAmount: strengthParts.amount || prev.strengthAmount,
                      strengthUnit: strengthParts.unit || prev.strengthUnit,
                      dosageForm: match.dosageForm || prev.dosageForm,
                    }))
                  }}
                />
              </label>
              <div className="text-sm font-medium text-ink-secondary">
                <span id={strengthId}>Strength</span>
                <StrengthAmountUnitField
                  amount={form.strengthAmount}
                  unit={form.strengthUnit}
                  disabled={isSubmitting}
                  className="mt-1"
                  inputClassName={fieldClass}
                  onChange={({ amount, unit }) =>
                    setForm((prev) => ({
                      ...prev,
                      strengthAmount: amount,
                      strengthUnit: unit,
                    }))
                  }
                />
              </div>
              <label
                htmlFor={formId}
                className="text-sm font-medium text-ink-secondary"
              >
                Dosage form
                <SuggestCombobox
                  id={formId}
                  value={form.dosageForm}
                  options={dosageFormOptions}
                  disabled={isSubmitting}
                  className="mt-1"
                  inputClassName={fieldClass}
                  placeholder="Tablet / Capsule / Syrup…"
                  onChange={(dosageForm) =>
                    setForm((prev) => ({ ...prev, dosageForm }))
                  }
                />
              </label>
              <label className="text-sm font-medium text-ink-secondary">
                Batch no.
                <input
                  value={form.batchNumber}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, batchNumber: event.target.value }))
                  }
                  className={`mt-1 ${fieldClass}`}
                />
              </label>
              <label className="text-sm font-medium text-ink-secondary">
                Expiry date
                <input
                  type="date"
                  value={form.expiryDate}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, expiryDate: event.target.value }))
                  }
                  className={`mt-1 ${fieldClass}`}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="text-sm font-medium text-ink-secondary">
                Pack unit
                <select
                  value={form.packUnit}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      packUnit: event.target.value as InventoryUnit,
                    }))
                  }
                  className={`mt-1 ${fieldClass}`}
                  disabled={mode === 'edit'}
                >
                  {PACK_UNITS.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-medium text-ink-secondary">
                Loose unit
                <select
                  value={form.looseUnit}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      looseUnit: event.target.value as InventoryUnit,
                    }))
                  }
                  className={`mt-1 ${fieldClass}`}
                  disabled={mode === 'edit'}
                >
                  {LOOSE_UNITS.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-medium text-ink-secondary">
                Loose / pack
                <input
                  type="number"
                  min={1}
                  value={form.looseUnitsPerPack}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      looseUnitsPerPack: event.target.value,
                    }))
                  }
                  className={`mt-1 ${fieldClass}`}
                  disabled={mode === 'edit'}
                />
              </label>
              <label className="text-sm font-medium text-ink-secondary">
                Reorder level
                <input
                  type="number"
                  min={0}
                  value={form.reorderLevelLoose}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      reorderLevelLoose: event.target.value,
                    }))
                  }
                  className={`mt-1 ${fieldClass}`}
                />
              </label>
            </div>

            <div className="rounded-md border border-border bg-canvas p-3">
              <p className="text-sm font-semibold text-ink-secondary">
                Stock adjustment
              </p>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium text-ink-secondary">
                  Packs to add ({formatUnitLabel(form.packUnit)})
                  <input
                    type="number"
                    min={0}
                    value={form.packsDelta}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, packsDelta: event.target.value }))
                    }
                    className={`mt-1 ${fieldClass}`}
                  />
                  <span className="mt-1 block text-xs text-muted">
                    = {previewLooseFromPacks}{' '}
                    {formatUnitLabel(form.looseUnit)} via pack conversion
                  </span>
                </label>
                <label className="text-sm font-medium text-ink-secondary">
                  Loose delta (+ add / − remove)
                  <input
                    type="number"
                    value={form.looseDelta}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, looseDelta: event.target.value }))
                    }
                    className={`mt-1 ${fieldClass}`}
                  />
                  <span className="mt-1 block text-xs text-muted">
                    Direct {formatUnitLabel(form.looseUnit)} adjustment
                  </span>
                </label>
              </div>
              {mode === 'edit' && item ? (
                <p className="mt-2 text-sm text-muted">
                  Current loose stock: {item.looseStockQuantity}{' '}
                  {formatUnitLabel(item.looseUnit)}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium text-ink-secondary">
                Cost / loose unit (Rs.)
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.unitCostPerLoose}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      unitCostPerLoose: event.target.value,
                    }))
                  }
                  className={`mt-1 ${fieldClass}`}
                />
              </label>
              <label className="text-sm font-medium text-ink-secondary">
                Selling / loose unit (Rs.)
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.sellingPricePerLoose}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      sellingPricePerLoose: event.target.value,
                    }))
                  }
                  className={`mt-1 ${fieldClass}`}
                />
              </label>
            </div>

            {error ? <p className="text-xs text-red-600">{error}</p> : null}
          </div>

          <div className="flex gap-2 border-t border-border px-4 py-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-md border border-border-strong bg-surface px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-canvas"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 rounded-md border border-accent bg-accent px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Saving…' : mode === 'create' ? 'Add item' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

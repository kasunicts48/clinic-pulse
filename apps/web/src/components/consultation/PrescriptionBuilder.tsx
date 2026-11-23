import { Copy, Plus, Trash2 } from 'lucide-react'
import {
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import type {
  DispenseSource,
  MealTiming,
  PrescriptionFrequency,
  PrescriptionItem,
} from '../../types/clinic'

export type MedicineCatalogEntry = {
  brandName: string
  genericName: string
  strength: string
}

/** Local master list — synced in-memory for zero-latency autocomplete. */
export const COMMON_DISPENSARY_MEDICINES: MedicineCatalogEntry[] = [
  { brandName: 'Panadol', genericName: 'Paracetamol', strength: '500 mg' },
  { brandName: 'Panadol Extend', genericName: 'Paracetamol', strength: '665 mg' },
  { brandName: 'Amoxil', genericName: 'Amoxicillin', strength: '500 mg' },
  { brandName: 'Augmentin', genericName: 'Amoxicillin + Clavulanate', strength: '625 mg' },
  { brandName: 'Zithromax', genericName: 'Azithromycin', strength: '500 mg' },
  { brandName: 'Ciproxin', genericName: 'Ciprofloxacin', strength: '500 mg' },
  { brandName: 'Flagyl', genericName: 'Metronidazole', strength: '400 mg' },
  { brandName: 'Nexium', genericName: 'Esomeprazole', strength: '20 mg' },
  { brandName: 'Losec', genericName: 'Omeprazole', strength: '20 mg' },
  { brandName: 'Motilium', genericName: 'Domperidone', strength: '10 mg' },
  { brandName: 'Buscopan', genericName: 'Hyoscine butylbromide', strength: '10 mg' },
  { brandName: 'Amlodipine', genericName: 'Amlodipine', strength: '5 mg' },
  { brandName: 'Atenolol', genericName: 'Atenolol', strength: '50 mg' },
  { brandName: 'Losartan', genericName: 'Losartan', strength: '50 mg' },
  { brandName: 'Metformin', genericName: 'Metformin', strength: '500 mg' },
  { brandName: 'Gliclazide', genericName: 'Gliclazide', strength: '80 mg' },
  { brandName: 'Atorvastatin', genericName: 'Atorvastatin', strength: '10 mg' },
  { brandName: 'Aspirin', genericName: 'Acetylsalicylic acid', strength: '75 mg' },
  { brandName: 'Clopidogrel', genericName: 'Clopidogrel', strength: '75 mg' },
  { brandName: 'Salbutamol Inhaler', genericName: 'Salbutamol', strength: '100 mcg/puff' },
  { brandName: 'Beclomethasone Inhaler', genericName: 'Beclomethasone', strength: '100 mcg/puff' },
  { brandName: 'Cetirizine', genericName: 'Cetirizine', strength: '10 mg' },
  { brandName: 'Loratadine', genericName: 'Loratadine', strength: '10 mg' },
  { brandName: 'Prednisolone', genericName: 'Prednisolone', strength: '5 mg' },
  { brandName: 'Diclofenac', genericName: 'Diclofenac sodium', strength: '50 mg' },
  { brandName: 'Ibuprofen', genericName: 'Ibuprofen', strength: '400 mg' },
  { brandName: 'ORS', genericName: 'Oral rehydration salts', strength: 'sachet' },
  { brandName: 'Vitamin C', genericName: 'Ascorbic acid', strength: '500 mg' },
  { brandName: 'Piriton', genericName: 'Chlorphenamine', strength: '4 mg' },
  { brandName: 'Cough Syrup', genericName: 'Dextromethorphan', strength: '15 mg/5 ml' },
]

const FREQUENCIES: PrescriptionFrequency[] = [
  'OD',
  'BD',
  'TDS',
  'QID',
  'NOCTE',
  'SOS',
  'CUSTOM',
]

const MEAL_TIMINGS: { value: MealTiming; label: string }[] = [
  { value: 'BEFORE_MEAL', label: 'Before meal' },
  { value: 'AFTER_MEAL', label: 'After meal' },
  { value: 'WITH_MEAL', label: 'With meal' },
  { value: 'ANY_TIME', label: 'Any time' },
]

export interface PrescriptionBuilderProps {
  tenantId: string
  items: PrescriptionItem[]
  onChange: (items: PrescriptionItem[]) => void
  medicines?: MedicineCatalogEntry[]
}

function createEmptyItem(tenantId: string): PrescriptionItem {
  return {
    id: crypto.randomUUID(),
    tenant_id: tenantId,
    medicineName: '',
    dosage: '1 tab',
    frequency: 'BD',
    durationDays: 3,
    mealTiming: 'AFTER_MEAL',
    dispenseSource: 'IN_HOUSE',
    quantityToDispense: 6,
  }
}

function filterMedicines(
  medicines: MedicineCatalogEntry[],
  query: string,
): MedicineCatalogEntry[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) {
    return medicines.slice(0, 8)
  }
  return medicines
    .filter((med) => {
      const haystack =
        `${med.brandName} ${med.genericName} ${med.strength}`.toLowerCase()
      return haystack.includes(normalized)
    })
    .slice(0, 8)
}

function estimateQuantity(
  dosage: string,
  frequency: PrescriptionFrequency,
  durationDays: number,
): number {
  const doseMatch = dosage.match(/(\d+(\.\d+)?)/)
  const doseUnits = doseMatch ? Number(doseMatch[1]) : 1
  const timesPerDay =
    frequency === 'OD' || frequency === 'NOCTE' || frequency === 'SOS'
      ? 1
      : frequency === 'BD'
        ? 2
        : frequency === 'TDS'
          ? 3
          : frequency === 'QID'
            ? 4
            : 1
  return Math.max(1, Math.ceil(doseUnits * timesPerDay * Math.max(durationDays, 1)))
}

type MedicineFieldProps = {
  item: PrescriptionItem
  medicines: MedicineCatalogEntry[]
  onUpdate: (patch: Partial<PrescriptionItem>) => void
  onAddAfter: () => void
}

function MedicineAutocompleteField({
  item,
  medicines,
  onUpdate,
  onAddAfter,
}: MedicineFieldProps) {
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)

  const suggestions = useMemo(
    () => filterMedicines(medicines, item.medicineName),
    [medicines, item.medicineName],
  )

  const applyMedicine = (med: MedicineCatalogEntry) => {
    onUpdate({
      medicineName: med.brandName,
      genericName: med.genericName,
      strength: med.strength,
    })
    setOpen(false)
    setActiveIndex(-1)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      setActiveIndex((prev) => Math.min(prev + 1, suggestions.length - 1))
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) => Math.max(prev - 1, -1))
      return
    }
    if (event.key === 'Enter' && open && activeIndex >= 0 && suggestions[activeIndex]) {
      event.preventDefault()
      applyMedicine(suggestions[activeIndex])
      return
    }
    if (event.key === 'Escape') {
      setOpen(false)
      setActiveIndex(-1)
      return
    }
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      onAddAfter()
    }
  }

  const displayHint =
    item.genericName || item.strength
      ? [item.genericName, item.strength].filter(Boolean).join(' · ')
      : null

  return (
    <div className="relative min-w-[12rem] flex-1">
      <label className="mb-1 block text-sm font-medium text-muted">
        Medicine
      </label>
      <input
        ref={inputRef}
        value={item.medicineName}
        onChange={(event) => {
          onUpdate({
            medicineName: event.target.value,
            genericName: undefined,
            strength: undefined,
          })
          setOpen(true)
          setActiveIndex(-1)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          window.setTimeout(() => setOpen(false), 120)
        }}
        onKeyDown={handleKeyDown}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        placeholder="Brand / generic / strength"
        className="cp-input"
        autoComplete="off"
      />
      {displayHint ? (
        <p className="mt-0.5 truncate text-xs text-muted">{displayHint}</p>
      ) : null}
      {open && suggestions.length > 0 ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-border bg-surface shadow-lg"
        >
          {suggestions.map((med, index) => (
            <li
              key={`${med.brandName}-${med.strength}`}
              role="option"
              aria-selected={index === activeIndex}
            >
              <button
                type="button"
                tabIndex={-1}
                className={`block w-full px-2.5 py-2 text-left text-sm ${
                  index === activeIndex
                    ? 'bg-accent text-white dark:text-gray-950'
                    : 'text-ink hover:bg-canvas'
                }`}
                onMouseDown={(event) => {
                  event.preventDefault()
                  applyMedicine(med)
                }}
              >
                <span className="font-medium">{med.brandName}</span>
                <span
                  className={`mt-0.5 block text-xs ${
                    index === activeIndex ? 'text-white/70' : 'text-muted'
                  }`}
                >
                  {med.genericName} · {med.strength}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

export function PrescriptionBuilder({
  tenantId,
  items,
  onChange,
  medicines = COMMON_DISPENSARY_MEDICINES,
}: PrescriptionBuilderProps) {
  const updateItem = (id: string, patch: Partial<PrescriptionItem>) => {
    onChange(
      items.map((item) => {
        if (item.id !== id) {
          return item
        }
        const next = { ...item, ...patch }
        const shouldRecalcQty =
          patch.dosage !== undefined ||
          patch.frequency !== undefined ||
          patch.durationDays !== undefined
        if (shouldRecalcQty && patch.quantityToDispense === undefined) {
          next.quantityToDispense = estimateQuantity(
            next.dosage,
            next.frequency,
            next.durationDays,
          )
        }
        return next
      }),
    )
  }

  const addItem = (afterId?: string) => {
    const nextItem = createEmptyItem(tenantId)
    if (!afterId) {
      onChange([...items, nextItem])
      return
    }
    const index = items.findIndex((item) => item.id === afterId)
    if (index < 0) {
      onChange([...items, nextItem])
      return
    }
    const next = [...items]
    next.splice(index + 1, 0, nextItem)
    onChange(next)
  }

  const duplicateItem = (id: string) => {
    const source = items.find((item) => item.id === id)
    if (!source) {
      return
    }
    const clone: PrescriptionItem = {
      ...source,
      id: crypto.randomUUID(),
    }
    const index = items.findIndex((item) => item.id === id)
    const next = [...items]
    next.splice(index + 1, 0, clone)
    onChange(next)
  }

  const removeItem = (id: string) => {
    onChange(items.filter((item) => item.id !== id))
  }

  const fieldClass = 'cp-input'

  return (
    <section
      className="rounded-lg border border-border bg-surface shadow-sm"
      aria-label="Prescription builder"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Prescription</h2>
          <p className="text-sm text-muted">
            Autocomplete is local · Ctrl/Cmd+Enter adds a row
          </p>
        </div>
        <button
          type="button"
          onClick={() => addItem()}
          className="inline-flex items-center gap-1.5 rounded-md border border-accent bg-accent px-3.5 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add medicine
        </button>
      </div>

      {items.length === 0 ? (
        <div className="px-4 py-8 text-center">
          <p className="text-sm text-muted">No medicines yet.</p>
          <button
            type="button"
            onClick={() => addItem()}
            className="mt-3 text-xs font-medium text-ink underline"
          >
            Add the first item
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((item, index) => (
            <li key={item.id} className="space-y-3 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted">
                  Item {index + 1}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => duplicateItem(item.id)}
                    className="inline-flex items-center gap-1 rounded border border-border-strong bg-surface px-2.5 py-1.5 text-sm font-medium text-ink-secondary hover:bg-canvas"
                    aria-label={`Duplicate item ${index + 1}`}
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="cp-btn-danger"
                    aria-label={`Remove item ${index + 1}`}
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Remove
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
                <MedicineAutocompleteField
                  item={item}
                  medicines={medicines}
                  onUpdate={(patch) => updateItem(item.id, patch)}
                  onAddAfter={() => addItem(item.id)}
                />

                <div className="grid flex-[2] grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-muted">
                      Dosage
                    </label>
                    <input
                      value={item.dosage}
                      onChange={(event) =>
                        updateItem(item.id, { dosage: event.target.value })
                      }
                      onKeyDown={(event) => {
                        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                          event.preventDefault()
                          addItem(item.id)
                        }
                      }}
                      placeholder="1 tab / 5 ml"
                      className={fieldClass}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-medium text-muted">
                      Frequency
                    </label>
                    <select
                      value={item.frequency}
                      onChange={(event) =>
                        updateItem(item.id, {
                          frequency: event.target.value as PrescriptionFrequency,
                        })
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

                  {item.frequency === 'CUSTOM' ? (
                    <div className="col-span-2 sm:col-span-1">
                      <label className="mb-1 block text-sm font-medium text-muted">
                        Custom freq.
                      </label>
                      <input
                        value={item.customFrequency ?? ''}
                        onChange={(event) =>
                          updateItem(item.id, {
                            customFrequency: event.target.value,
                          })
                        }
                        placeholder="e.g. every 6h"
                        className={fieldClass}
                      />
                    </div>
                  ) : null}

                  <div>
                    <label className="mb-1 block text-sm font-medium text-muted">
                      Duration (days)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={item.durationDays}
                      onChange={(event) =>
                        updateItem(item.id, {
                          durationDays: Number(event.target.value) || 1,
                        })
                      }
                      className={fieldClass}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-medium text-muted">
                      Meal timing
                    </label>
                    <select
                      value={item.mealTiming}
                      onChange={(event) =>
                        updateItem(item.id, {
                          mealTiming: event.target.value as MealTiming,
                        })
                      }
                      className={fieldClass}
                    >
                      {MEAL_TIMINGS.map((timing) => (
                        <option key={timing.value} value={timing.value}>
                          {timing.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-medium text-muted">
                      Qty to dispense
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={item.quantityToDispense}
                      onChange={(event) =>
                        updateItem(item.id, {
                          quantityToDispense: Number(event.target.value) || 1,
                        })
                      }
                      className={fieldClass}
                    />
                  </div>
                </div>
              </div>

              <div
                className="inline-flex rounded-md border border-border-strong bg-canvas p-0.5"
                role="group"
                aria-label={`Dispense source for item ${index + 1}`}
              >
                {([
                  ['IN_HOUSE', 'In-house'],
                  ['OUTSIDE_PHARMACY', 'Outside pharmacy'],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={item.dispenseSource === value}
                    onClick={() =>
                      updateItem(item.id, {
                        dispenseSource: value satisfies DispenseSource,
                      })
                    }
                    className={`rounded px-3 py-1.5 text-sm font-medium ${
                      item.dispenseSource === value
                        ? value === 'IN_HOUSE'
                          ? 'bg-teal-700 text-white'
                          : 'bg-ink-secondary text-white'
                        : 'text-muted hover:bg-surface'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

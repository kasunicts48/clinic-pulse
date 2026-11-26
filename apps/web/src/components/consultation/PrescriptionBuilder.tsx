import { Copy, Plus, Trash2 } from 'lucide-react'
import {
  useEffect,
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
import { StatusBanner } from '../ui/StatusBanner'
import {
  buildMedicineSuggestions,
  createEmptyPrescriptionItem,
  createPrescriptionItemFromSuggestion,
  defaultsFromSuggestion,
  estimateQuantity,
  filterMedicineSuggestions,
  findDuplicateMedicine,
  isMedicineAlreadyPrescribed,
  suggestionMeta,
  type MedicineSuggestion,
} from '../../utils/prescriptionMedicines'
import {
  loadRecentMedicines,
  rememberRecentMedicine,
} from '../../utils/recentMedicines'

/** Fallback list when stock/catalog are empty. */
export const COMMON_DISPENSARY_MEDICINES: Array<{
  brandName: string
  genericName: string
  strength: string
  dosageForm?: string
}> = [
  { brandName: 'Panadol', genericName: 'Paracetamol', strength: '500 mg', dosageForm: 'Tablet' },
  { brandName: 'Panadol Extend', genericName: 'Paracetamol', strength: '665 mg', dosageForm: 'Tablet' },
  { brandName: 'Amoxil', genericName: 'Amoxicillin', strength: '500 mg', dosageForm: 'Capsule' },
  { brandName: 'Augmentin', genericName: 'Amoxicillin + Clavulanate', strength: '625 mg', dosageForm: 'Tablet' },
  { brandName: 'Zithromax', genericName: 'Azithromycin', strength: '500 mg', dosageForm: 'Tablet' },
  { brandName: 'Ciproxin', genericName: 'Ciprofloxacin', strength: '500 mg', dosageForm: 'Tablet' },
  { brandName: 'Flagyl', genericName: 'Metronidazole', strength: '400 mg', dosageForm: 'Tablet' },
  { brandName: 'Nexium', genericName: 'Esomeprazole', strength: '20 mg', dosageForm: 'Tablet' },
  { brandName: 'Losec', genericName: 'Omeprazole', strength: '20 mg', dosageForm: 'Capsule' },
  { brandName: 'Motilium', genericName: 'Domperidone', strength: '10 mg', dosageForm: 'Tablet' },
  { brandName: 'Buscopan', genericName: 'Hyoscine butylbromide', strength: '10 mg', dosageForm: 'Tablet' },
  { brandName: 'Amlodipine', genericName: 'Amlodipine', strength: '5 mg', dosageForm: 'Tablet' },
  { brandName: 'Atenolol', genericName: 'Atenolol', strength: '50 mg', dosageForm: 'Tablet' },
  { brandName: 'Losartan', genericName: 'Losartan', strength: '50 mg', dosageForm: 'Tablet' },
  { brandName: 'Metformin', genericName: 'Metformin', strength: '500 mg', dosageForm: 'Tablet' },
  { brandName: 'Gliclazide', genericName: 'Gliclazide', strength: '80 mg', dosageForm: 'Tablet' },
  { brandName: 'Atorvastatin', genericName: 'Atorvastatin', strength: '10 mg', dosageForm: 'Tablet' },
  { brandName: 'Aspirin', genericName: 'Acetylsalicylic acid', strength: '75 mg', dosageForm: 'Tablet' },
  { brandName: 'Clopidogrel', genericName: 'Clopidogrel', strength: '75 mg', dosageForm: 'Tablet' },
  { brandName: 'Salbutamol Inhaler', genericName: 'Salbutamol', strength: '100 mcg/puff', dosageForm: 'Inhaler' },
  { brandName: 'Beclomethasone Inhaler', genericName: 'Beclomethasone', strength: '100 mcg/puff', dosageForm: 'Inhaler' },
  { brandName: 'Cetirizine', genericName: 'Cetirizine', strength: '10 mg', dosageForm: 'Tablet' },
  { brandName: 'Loratadine', genericName: 'Loratadine', strength: '10 mg', dosageForm: 'Tablet' },
  { brandName: 'Prednisolone', genericName: 'Prednisolone', strength: '5 mg', dosageForm: 'Tablet' },
  { brandName: 'Diclofenac', genericName: 'Diclofenac sodium', strength: '50 mg', dosageForm: 'Tablet' },
  { brandName: 'Ibuprofen', genericName: 'Ibuprofen', strength: '400 mg', dosageForm: 'Tablet' },
  { brandName: 'ORS', genericName: 'Oral rehydration salts', strength: 'sachet', dosageForm: 'Sachet' },
  { brandName: 'Vitamin C', genericName: 'Ascorbic acid', strength: '500 mg', dosageForm: 'Tablet' },
  { brandName: 'Piriton', genericName: 'Chlorphenamine', strength: '4 mg', dosageForm: 'Tablet' },
  { brandName: 'Cough Syrup', genericName: 'Dextromethorphan', strength: '15 mg/5 ml', dosageForm: 'Syrup' },
]

/** @deprecated Prefer MedicineSuggestion — kept for older imports. */
export type MedicineCatalogEntry = {
  brandName: string
  genericName: string
  strength: string
  dosageForm?: string
}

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

const FIELD_LABEL_CLASS =
  'mb-1 block h-5 truncate whitespace-nowrap text-xs font-medium text-muted'

export interface PrescriptionBuilderProps {
  tenantId: string
  items: PrescriptionItem[]
  onChange: (items: PrescriptionItem[]) => void
  medicines?: MedicineSuggestion[]
  recentMedicines?: MedicineSuggestion[]
}

type SuggestionListProps = {
  listId: string
  suggestions: MedicineSuggestion[]
  activeIndex: number
  onPick: (med: MedicineSuggestion) => void
}

function SuggestionList({
  listId,
  suggestions,
  activeIndex,
  onPick,
}: SuggestionListProps) {
  if (suggestions.length === 0) {
    return null
  }
  return (
    <ul
      id={listId}
      role="listbox"
      className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-border bg-surface shadow-lg"
    >
      {suggestions.map((med, index) => (
        <li
          key={med.key}
          role="option"
          aria-selected={index === activeIndex}
        >
          <button
            type="button"
            tabIndex={-1}
            className={`block w-full cursor-pointer px-2.5 py-2 text-left text-sm transition duration-100 ${
              index === activeIndex
                ? 'bg-accent text-white dark:text-gray-950'
                : 'text-ink hover:bg-canvas'
            }`}
            onMouseDown={(event) => {
              event.preventDefault()
              onPick(med)
            }}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="font-medium">{med.brandName}</span>
              {med.inStock ? (
                <span
                  className={`shrink-0 text-[10px] font-semibold uppercase ${
                    index === activeIndex ? 'text-white/80' : 'text-teal-700'
                  }`}
                >
                  In stock
                </span>
              ) : null}
            </span>
            <span
              className={`mt-0.5 block truncate text-xs ${
                index === activeIndex ? 'text-white/70' : 'text-muted'
              }`}
            >
              {suggestionMeta(med)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

type MedicineFieldProps = {
  item: PrescriptionItem
  medicines: MedicineSuggestion[]
  items: PrescriptionItem[]
  onUpdate: (patch: Partial<PrescriptionItem>) => void
  onRemember: (med: MedicineSuggestion) => void
  onDuplicateWarning: (message: string) => void
  onAddAfter: () => void
  inputId: string
  autoFocus?: boolean
}

function MedicineAutocompleteField({
  item,
  medicines,
  items,
  onUpdate,
  onRemember,
  onDuplicateWarning,
  onAddAfter,
  inputId,
  autoFocus = false,
}: MedicineFieldProps) {
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)

  const suggestions = useMemo(
    () =>
      filterMedicineSuggestions(medicines, item.medicineName, 10, {
        prescribedItems: items,
        excludeItemId: item.id,
      }),
    [medicines, item.medicineName, items, item.id],
  )

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus()
    }
  }, [autoFocus, item.id])

  const applyMedicine = (med: MedicineSuggestion) => {
    const duplicate = findDuplicateMedicine(
      items,
      {
        medicineName: med.brandName,
        genericName: med.genericName,
        strength: med.strength,
      },
      { excludeId: item.id },
    )
    if (duplicate) {
      onDuplicateWarning(duplicate.message)
      setOpen(false)
      return
    }
    const defaults = defaultsFromSuggestion(med)
    onUpdate({
      medicineName: med.brandName,
      genericName: med.genericName || undefined,
      strength: med.strength || undefined,
      dosage: defaults.dosage,
      dispenseSource: defaults.dispenseSource,
      quantityToDispense: defaults.quantityToDispense,
    })
    onRemember(med)
    setOpen(false)
    setActiveIndex(0)
    window.setTimeout(() => {
      const dose = document.getElementById(`rx-dose-${item.id}`)
      if (dose instanceof HTMLElement) {
        dose.focus()
      }
    }, 0)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      setActiveIndex((prev) =>
        Math.min(prev + 1, Math.max(suggestions.length - 1, 0)),
      )
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) => Math.max(prev - 1, 0))
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (open && suggestions.length > 0) {
        const chosen =
          suggestions[Math.max(0, Math.min(activeIndex, suggestions.length - 1))]
        if (chosen) {
          applyMedicine(chosen)
        }
        return
      }
      if (item.medicineName.trim()) {
        onAddAfter()
      }
      return
    }
    if (event.key === 'Escape') {
      setOpen(false)
      return
    }
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      onAddAfter()
    }
  }

  return (
    <div className="relative min-w-0">
      <input
        id={inputId}
        ref={inputRef}
        value={item.medicineName}
        onChange={(event) => {
          onUpdate({
            medicineName: event.target.value,
            genericName: undefined,
            strength: undefined,
          })
          setOpen(true)
          setActiveIndex(0)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          window.setTimeout(() => setOpen(false), 120)
        }}
        onKeyDown={handleKeyDown}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open && suggestions.length > 0}
        aria-controls={listId}
        placeholder="Brand or generic…"
        className="cp-input min-h-9"
        autoComplete="off"
      />
      {open ? (
        <SuggestionList
          listId={listId}
          suggestions={suggestions}
          activeIndex={activeIndex}
          onPick={applyMedicine}
        />
      ) : null}
    </div>
  )
}

type QuickAddProps = {
  medicines: MedicineSuggestion[]
  recent: MedicineSuggestion[]
  prescribedItems: PrescriptionItem[]
  onAdd: (med: MedicineSuggestion) => void
}

function QuickAddMedicineBar({
  medicines,
  recent,
  prescribedItems,
  onAdd,
}: QuickAddProps) {
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)

  const suggestions = useMemo(
    () =>
      filterMedicineSuggestions(medicines, query, 10, {
        prescribedItems,
      }),
    [medicines, query, prescribedItems],
  )

  const availableRecent = useMemo(
    () =>
      recent.filter(
        (med) =>
          !isMedicineAlreadyPrescribed(prescribedItems, {
            medicineName: med.brandName,
            genericName: med.genericName,
            strength: med.strength,
          }),
      ),
    [recent, prescribedItems],
  )

  const resolve = (med: MedicineSuggestion) =>
    medicines.find((entry) => entry.key === med.key) ?? med

  const pick = (
    med: MedicineSuggestion,
    options?: { keepFocus?: boolean; openSuggestions?: boolean },
  ) => {
    onAdd(resolve(med))
    setQuery('')
    setActiveIndex(0)
    setOpen(options?.openSuggestions ?? false)
    if (options?.keepFocus !== false) {
      // Defer focus so it does not race with blur/mousedown on chips.
      window.setTimeout(() => {
        inputRef.current?.focus()
      }, 0)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      setActiveIndex((prev) =>
        Math.min(prev + 1, Math.max(suggestions.length - 1, 0)),
      )
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) => Math.max(prev - 1, 0))
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!open || suggestions.length === 0) {
        return
      }
      const chosen =
        suggestions[Math.max(0, Math.min(activeIndex, suggestions.length - 1))]
      if (chosen) {
        pick(chosen, { openSuggestions: false })
      }
      return
    }
    if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="space-y-2 border-b border-border px-4 py-3">
      <div className="relative">
        <label htmlFor="rx-quick-add" className="sr-only">
          Quick add medicine
        </label>
        <input
          id="rx-quick-add"
          ref={inputRef}
          value={query}
          onChange={(event) => {
            const next = event.target.value
            setQuery(next)
            setOpen(next.trim().length > 0)
            setActiveIndex(0)
          }}
          onFocus={() => {
            // Only reopen suggestions when the doctor is already typing.
            if (query.trim().length > 0) {
              setOpen(true)
            }
          }}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 120)
          }}
          onKeyDown={handleKeyDown}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && suggestions.length > 0}
          aria-controls={listId}
          placeholder="Type brand or generic · Enter adds the line"
          className="cp-input min-h-10"
          autoComplete="off"
        />
        {open && suggestions.length > 0 ? (
          <SuggestionList
            listId={listId}
            suggestions={suggestions}
            activeIndex={activeIndex}
            onPick={(med) => pick(med, { openSuggestions: false })}
          />
        ) : null}
      </div>
      {availableRecent.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-muted whitespace-nowrap">
            Recent
          </span>
          {availableRecent.slice(0, 8).map((med) => (
            <button
              key={`recent-${med.key}`}
              type="button"
              onMouseDown={(event) => {
                // Prevent input blur/focus from opening the typeahead.
                event.preventDefault()
              }}
              onClick={() => pick(med, { openSuggestions: false })}
              className="cp-chip inline-flex items-center gap-1"
              title={suggestionMeta(med)}
            >
              <span>{med.brandName}</span>
              {med.strength ? (
                <span className="font-normal text-muted">{med.strength}</span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function PrescriptionBuilder({
  tenantId,
  items,
  onChange,
  medicines: medicinesProp,
  recentMedicines: recentProp,
}: PrescriptionBuilderProps) {
  const [recent, setRecent] = useState<MedicineSuggestion[]>(() =>
    recentProp ?? loadRecentMedicines(tenantId),
  )
  const [focusItemId, setFocusItemId] = useState<string | null>(null)
  const [warningMessage, setWarningMessage] = useState('')
  const warningTimerRef = useRef<number | null>(null)

  useEffect(() => {
    setRecent(recentProp ?? loadRecentMedicines(tenantId))
  }, [tenantId, recentProp])

  useEffect(() => {
    return () => {
      if (warningTimerRef.current !== null) {
        window.clearTimeout(warningTimerRef.current)
      }
    }
  }, [])

  const showDuplicateWarning = (message: string) => {
    setWarningMessage(message)
    if (warningTimerRef.current !== null) {
      window.clearTimeout(warningTimerRef.current)
    }
    warningTimerRef.current = window.setTimeout(() => {
      setWarningMessage('')
      warningTimerRef.current = null
    }, 3200)
  }

  const resolvedMedicines = useMemo(() => {
    if (medicinesProp && medicinesProp.length > 0) {
      const byKey = new Map<string, MedicineSuggestion>()
      for (const med of medicinesProp) {
        byKey.set(med.key, med)
      }
      for (const med of recent) {
        if (!byKey.has(med.key)) {
          byKey.set(med.key, med)
        }
      }
      return Array.from(byKey.values())
    }
    return buildMedicineSuggestions({
      common: COMMON_DISPENSARY_MEDICINES,
      recent,
    })
  }, [medicinesProp, recent])

  const remember = (med: MedicineSuggestion) => {
    setRecent(
      rememberRecentMedicine(tenantId, {
        brandName: med.brandName,
        genericName: med.genericName,
        strength: med.strength,
        dosageForm: med.dosageForm,
      }),
    )
  }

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

  const addEmptyItem = (afterId?: string) => {
    const nextItem = createEmptyPrescriptionItem(tenantId)
    if (!afterId) {
      onChange([...items, nextItem])
      setFocusItemId(nextItem.id)
      return
    }
    const index = items.findIndex((item) => item.id === afterId)
    if (index < 0) {
      onChange([...items, nextItem])
      setFocusItemId(nextItem.id)
      return
    }
    const next = [...items]
    next.splice(index + 1, 0, nextItem)
    onChange(next)
    setFocusItemId(nextItem.id)
  }

  const addFromSuggestion = (med: MedicineSuggestion) => {
    const duplicate = findDuplicateMedicine(items, {
      medicineName: med.brandName,
      genericName: med.genericName,
      strength: med.strength,
    })
    if (duplicate) {
      showDuplicateWarning(duplicate.message)
      return
    }
    const nextItem = createPrescriptionItemFromSuggestion(tenantId, med)
    remember(med)
    // Replace a trailing blank line if present; otherwise append.
    const last = items[items.length - 1]
    if (last && !last.medicineName.trim()) {
      onChange([...items.slice(0, -1), nextItem])
    } else {
      onChange([...items, nextItem])
    }
  }

  const duplicateItem = (id: string) => {
    const source = items.find((item) => item.id === id)
    if (!source) {
      return
    }
    if (source.medicineName.trim()) {
      const duplicate = findDuplicateMedicine(
        items,
        {
          medicineName: source.medicineName,
          genericName: source.genericName,
          strength: source.strength,
        },
        { excludeId: source.id },
      )
      // Cloning always creates a same-brand duplicate of this line.
      showDuplicateWarning(
        duplicate?.message ??
          `${source.medicineName} is already on this prescription.`,
      )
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
    setFocusItemId(clone.id)
  }

  const removeItem = (id: string) => {
    onChange(items.filter((item) => item.id !== id))
  }

  const fieldClass = 'cp-input min-h-9'

  return (
    <section className="cp-card" aria-label="Prescription builder">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Prescription</h2>
          <p className="text-sm text-muted">
            Search brand/generic · Enter adds · stock prefills dose & source
          </p>
        </div>
        <button
          type="button"
          onClick={() => addEmptyItem()}
          className="inline-flex items-center gap-1.5 rounded-md border border-accent bg-accent px-3.5 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add blank line
        </button>
      </div>

      <QuickAddMedicineBar
        medicines={resolvedMedicines}
        recent={recent}
        prescribedItems={items}
        onAdd={addFromSuggestion}
      />

      {warningMessage ? (
        <div className="px-4 pt-3">
          <StatusBanner message={warningMessage} tone="error" />
        </div>
      ) : null}

      {items.length === 0 ? (
        <div className="px-4 py-6 text-center">
          <p className="text-sm text-muted">
            No medicines yet — use the search above or add a blank line.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((item, index) => {
            const medicineId = `rx-medicine-${item.id}`
            const doseId = `rx-dose-${item.id}`
            const freqId = `rx-freq-${item.id}`
            const daysId = `rx-days-${item.id}`
            const mealId = `rx-meal-${item.id}`
            const qtyId = `rx-qty-${item.id}`
            const strengthHint =
              item.genericName || item.strength
                ? [item.genericName, item.strength].filter(Boolean).join(' · ')
                : null

            return (
              <li key={item.id} className="space-y-2 px-4 py-3">
                <p className="text-xs font-semibold tracking-wide text-muted uppercase">
                  Item {index + 1}
                </p>

                <div className="grid grid-cols-1 items-start gap-x-2 gap-y-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[minmax(11rem,2fr)_6.25rem_5rem_4.75rem_minmax(7.5rem,0.9fr)_auto_4.75rem_auto]">
                  <div className="min-w-0 sm:col-span-2 lg:col-span-2 xl:col-span-1">
                    <label htmlFor={medicineId} className={FIELD_LABEL_CLASS}>
                      Medicine
                    </label>
                    <MedicineAutocompleteField
                      item={item}
                      medicines={resolvedMedicines}
                      items={items}
                      onUpdate={(patch) => updateItem(item.id, patch)}
                      onRemember={remember}
                      onDuplicateWarning={showDuplicateWarning}
                      onAddAfter={() => addEmptyItem(item.id)}
                      inputId={medicineId}
                      autoFocus={focusItemId === item.id}
                    />
                    <p
                      className="mt-1 h-4 truncate text-xs text-muted"
                      title={strengthHint ?? undefined}
                    >
                      {strengthHint ?? '\u00A0'}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <label htmlFor={doseId} className={FIELD_LABEL_CLASS}>
                      Dose
                    </label>
                    <input
                      id={doseId}
                      value={item.dosage}
                      onChange={(event) =>
                        updateItem(item.id, { dosage: event.target.value })
                      }
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault()
                          addEmptyItem(item.id)
                        }
                      }}
                      placeholder="1 tab / 5 ml"
                      className={fieldClass}
                    />
                  </div>

                  <div className="min-w-0">
                    <label htmlFor={freqId} className={FIELD_LABEL_CLASS}>
                      Frequency
                    </label>
                    <select
                      id={freqId}
                      value={item.frequency}
                      onChange={(event) =>
                        updateItem(item.id, {
                          frequency: event.target
                            .value as PrescriptionFrequency,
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

                  <div className="min-w-0">
                    <label htmlFor={daysId} className={FIELD_LABEL_CLASS}>
                      Days
                    </label>
                    <input
                      id={daysId}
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

                  <div className="min-w-0">
                    <label htmlFor={mealId} className={FIELD_LABEL_CLASS}>
                      Meal timing
                    </label>
                    <select
                      id={mealId}
                      value={item.mealTiming}
                      onChange={(event) =>
                        updateItem(item.id, {
                          mealTiming: event.target.value as MealTiming,
                        })
                      }
                      className={`${fieldClass} whitespace-nowrap`}
                    >
                      {MEAL_TIMINGS.map((timing) => (
                        <option key={timing.value} value={timing.value}>
                          {timing.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="min-w-0 sm:col-span-2 lg:col-span-2 xl:col-span-1">
                    <p className={FIELD_LABEL_CLASS}>Source</p>
                    <div
                      className="inline-flex min-h-9 w-full max-w-full items-stretch overflow-hidden rounded-xl border border-border bg-canvas p-0.5"
                      role="group"
                      aria-label={`Dispense source for item ${index + 1}`}
                    >
                      {(
                        [
                          ['IN_HOUSE', 'In-house'],
                          ['OUTSIDE_PHARMACY', 'Outside'],
                        ] as const
                      ).map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={item.dispenseSource === value}
                          onClick={() =>
                            updateItem(item.id, {
                              dispenseSource: value satisfies DispenseSource,
                            })
                          }
                          className={`min-w-0 flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-semibold ${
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
                  </div>

                  <div className="min-w-0">
                    <label htmlFor={qtyId} className={FIELD_LABEL_CLASS}>
                      Qty
                    </label>
                    <input
                      id={qtyId}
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

                  <div className="min-w-0">
                    <p className={FIELD_LABEL_CLASS} aria-hidden="true">
                      Actions
                    </p>
                    <div className="flex min-h-9 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => duplicateItem(item.id)}
                        className="cp-btn px-2.5"
                        aria-label={`Duplicate item ${index + 1}`}
                        title="Duplicate"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="cp-btn-danger px-2.5"
                        aria-label={`Remove item ${index + 1}`}
                        title="Remove"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                {item.frequency === 'CUSTOM' ? (
                  <div className="max-w-sm">
                    <label
                      htmlFor={`rx-custom-freq-${item.id}`}
                      className={FIELD_LABEL_CLASS}
                    >
                      Custom frequency
                    </label>
                    <input
                      id={`rx-custom-freq-${item.id}`}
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
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

import { useId, useMemo, useState } from 'react'
import {
  canonicalizeClinicalTag,
  parseClinicalTagList,
  uniqueClinicalTags,
} from '../../utils/clinicalFactorSuggestions'
import { SuggestCombobox, type SuggestOption } from './SuggestCombobox'

export type SuggestChipTone = 'allergy' | 'chronic' | 'neutral'

export interface SuggestChipFieldProps {
  id?: string
  label: string
  values: string[]
  suggestions: readonly string[]
  onChange: (values: string[]) => void
  placeholder?: string
  disabled?: boolean
  tone?: SuggestChipTone
  hint?: string
  inputClassName?: string
}

const CHIP_CLASS: Record<SuggestChipTone, string> = {
  allergy:
    'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100',
  chronic:
    'border-orange-300 bg-orange-50 text-orange-900 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-100',
  neutral:
    'border-border bg-surface-muted text-ink-secondary',
}

export function SuggestChipField({
  id,
  label,
  values,
  suggestions,
  onChange,
  placeholder = 'Type to search or add…',
  disabled = false,
  tone = 'neutral',
  hint = 'Pick a suggestion or type a custom value. Enter or comma adds.',
  inputClassName = 'cp-input',
}: SuggestChipFieldProps) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const [input, setInput] = useState('')

  const options: SuggestOption[] = useMemo(() => {
    const selected = new Set(values.map((value) => value.toLowerCase()))
    return suggestions
      .filter((suggestion) => !selected.has(suggestion.toLowerCase()))
      .map((suggestion) => ({ value: suggestion }))
  }, [suggestions, values])

  const addRaw = (raw: string) => {
    const parts = parseClinicalTagList(raw).map((part) =>
      canonicalizeClinicalTag(part, suggestions),
    )
    if (parts.length === 0) {
      return
    }
    onChange(uniqueClinicalTags([...values, ...parts]))
    setInput('')
  }

  const removeValue = (tag: string) => {
    onChange(values.filter((item) => item !== tag))
  }

  return (
    <div>
      <label
        htmlFor={fieldId}
        className="mb-1 block text-sm font-medium text-ink-secondary"
      >
        {label}
      </label>
      {values.length > 0 ? (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {values.map((tag) => (
            <button
              key={tag}
              type="button"
              disabled={disabled}
              onClick={() => removeValue(tag)}
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs font-semibold disabled:opacity-50 ${CHIP_CLASS[tone]}`}
            >
              {tag}
              <span aria-hidden="true">×</span>
              <span className="sr-only">Remove {tag}</span>
            </button>
          ))}
        </div>
      ) : null}
      <SuggestCombobox
        id={fieldId}
        value={input}
        options={options}
        disabled={disabled}
        placeholder={placeholder}
        inputClassName={inputClassName}
        emptyMessage="No matches — press Enter to add custom"
        maxOptions={10}
        onChange={setInput}
        onSelectOption={(option) => {
          addRaw(option.value)
        }}
        onCommitCustom={(raw) => {
          addRaw(raw)
        }}
      />
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  )
}

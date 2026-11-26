import { ChevronDown } from 'lucide-react'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'

export type SuggestOption = {
  value: string
  label?: string
  meta?: string
}

export interface SuggestComboboxProps {
  id?: string
  value: string
  options: SuggestOption[]
  onChange: (value: string) => void
  onSelectOption?: (option: SuggestOption) => void
  /**
   * Called when the user commits free text with Enter/comma and no list
   * option was chosen (custom chip / tag entry).
   */
  onCommitCustom?: (raw: string) => void
  placeholder?: string
  disabled?: boolean
  className?: string
  inputClassName?: string
  emptyMessage?: string
  maxOptions?: number
}

function filterOptions(
  options: SuggestOption[],
  query: string,
  limit: number,
): SuggestOption[] {
  const normalized = query.trim().toLowerCase()
  const ranked = options
    .map((option) => {
      const value = option.value.toLowerCase()
      const label = (option.label ?? option.value).toLowerCase()
      const meta = (option.meta ?? '').toLowerCase()
      let score = -1
      if (!normalized) {
        score = 1
      } else if (value === normalized || label === normalized) {
        score = 100
      } else if (value.startsWith(normalized) || label.startsWith(normalized)) {
        score = 80
      } else if (value.includes(normalized) || label.includes(normalized)) {
        score = 50
      } else if (meta.includes(normalized)) {
        score = 20
      }
      return { option, score }
    })
    .filter((entry) => entry.score >= 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.option.value.localeCompare(b.option.value, undefined, {
          sensitivity: 'base',
        }),
    )
  const seen = new Set<string>()
  const unique: SuggestOption[] = []
  for (const entry of ranked) {
    const key = entry.option.value.toLowerCase()
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    unique.push(entry.option)
    if (unique.length >= limit) {
      break
    }
  }
  return unique
}

export function SuggestCombobox({
  id,
  value,
  options,
  onChange,
  onSelectOption,
  onCommitCustom,
  placeholder,
  disabled = false,
  className = '',
  inputClassName = 'cp-input',
  emptyMessage = 'No matches',
  maxOptions = 8,
}: SuggestComboboxProps) {
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)

  const suggestions = useMemo(
    () => filterOptions(options, value, maxOptions),
    [options, value, maxOptions],
  )

  useEffect(() => {
    setActiveIndex(0)
  }, [value, open])

  const pick = (option: SuggestOption) => {
    onChange(option.value)
    onSelectOption?.(option)
    setOpen(false)
    inputRef.current?.focus()
  }

  const commitCustom = () => {
    if (!onCommitCustom) {
      return
    }
    const raw = value.trim()
    if (!raw) {
      return
    }
    onCommitCustom(raw)
    setOpen(false)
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
          pick(chosen)
        }
        return
      }
      commitCustom()
      return
    }
    if (event.key === ',' && onCommitCustom) {
      event.preventDefault()
      commitCustom()
      return
    }
    if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className={`relative ${className}`}>
      <div className="relative">
        <input
          id={id}
          ref={inputRef}
          value={value}
          disabled={disabled}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          className={`${inputClassName} pr-9`}
          onChange={(event) => {
            onChange(event.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 120)
          }}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          className="absolute top-1/2 right-1.5 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-surface-muted disabled:opacity-50"
          aria-label="Show suggestions"
          onMouseDown={(event) => {
            event.preventDefault()
            setOpen((prev) => !prev)
            inputRef.current?.focus()
          }}
        >
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-border bg-surface shadow-lg"
        >
          {suggestions.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted">{emptyMessage}</li>
          ) : (
            suggestions.map((option, index) => (
              <li
                key={`${option.value}-${index}`}
                role="option"
                aria-selected={index === activeIndex}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  className={`block w-full px-3 py-2 text-left text-sm ${
                    index === activeIndex
                      ? 'bg-accent text-white dark:text-slate-950'
                      : 'text-ink hover:bg-canvas'
                  }`}
                  onMouseDown={(event) => {
                    event.preventDefault()
                    pick(option)
                  }}
                >
                  <span className="font-medium">
                    {option.label ?? option.value}
                  </span>
                  {option.meta ? (
                    <span
                      className={`mt-0.5 block truncate text-xs ${
                        index === activeIndex
                          ? 'text-white/70'
                          : 'text-muted'
                      }`}
                    >
                      {option.meta}
                    </span>
                  ) : null}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  )
}

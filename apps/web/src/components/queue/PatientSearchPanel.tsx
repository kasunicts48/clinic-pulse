import { History, ListPlus, Search, X } from 'lucide-react'
import { useEffect, useId, useRef, type KeyboardEvent } from 'react'
import type { Patient } from '../../types/clinic'

export interface PatientSearchPanelProps {
  query: string
  results: Patient[]
  isSearching?: boolean
  onQueryChange: (query: string) => void
  onSelectHistory: (patient: Patient) => void
  onAddToQueue: (patient: Patient) => void
}

function genderLabel(gender: Patient['gender']): string {
  switch (gender) {
    case 'MALE':
      return 'M'
    case 'FEMALE':
      return 'F'
    case 'OTHER':
      return 'O'
  }
}

export function PatientSearchPanel({
  query,
  results,
  isSearching = false,
  onQueryChange,
  onSelectHistory,
  onAddToQueue,
}: PatientSearchPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const listId = useId()

  useEffect(() => {
    const focusIfIdle = (event: globalThis.KeyboardEvent) => {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }

      const isSlash = event.key === '/'
      const isCtrlK =
        (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k'

      if (!isSlash && !isCtrlK) {
        return
      }

      event.preventDefault()
      inputRef.current?.focus()
      inputRef.current?.select()
    }

    window.addEventListener('keydown', focusIfIdle)
    return () => window.removeEventListener('keydown', focusIfIdle)
  }, [])

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      if (query) {
        onQueryChange('')
      } else {
        inputRef.current?.blur()
      }
    }
  }

  const showEmpty =
    query.trim().length > 0 && !isSearching && results.length === 0

  return (
    <section className="cp-card" aria-label="Patient search">
      <div className="border-b border-border cp-section-chrome">
        <label htmlFor={inputId} className="sr-only">
          Search patients by name, mobile, NIC, or clinic patient ID
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            id={inputId}
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Name, mobile, NIC, or clinic ID…"
            autoComplete="off"
            spellCheck={false}
            aria-controls={listId}
            aria-autocomplete="list"
            className="cp-input py-3 pr-24 pl-10 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
          />
          <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
            {query ? (
              <button
                type="button"
                onClick={() => {
                  onQueryChange('')
                  inputRef.current?.focus()
                }}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-muted transition hover:bg-surface-muted hover:text-ink active:scale-95"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
            <kbd className="hidden rounded border border-border bg-canvas px-1.5 py-0.5 font-mono text-xs text-muted sm:inline">
              / or Ctrl+K
            </kbd>
          </div>
        </div>
        <p className="mt-2 text-sm text-muted">
          Match full name, mobile, NIC (old/new), or clinic patient ID. Esc clears.
        </p>
      </div>

      <div id={listId} className="max-h-[28rem] overflow-y-auto" role="listbox">
        {isSearching ? (
          <p className="px-4 py-6 text-center text-sm text-muted">
            Searching…
          </p>
        ) : null}

        {showEmpty ? (
          <p className="px-4 py-6 text-center text-sm text-muted">
            No patients match “{query.trim()}”.
          </p>
        ) : null}

        {!isSearching && query.trim().length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted">
            Type to find a patient — designed for rush-hour lookup.
          </p>
        ) : null}

        <ul className="divide-y divide-border">
          {results.map((patient) => (
            <li key={patient.id} className="cp-section-chrome">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <p className="truncate text-base font-semibold text-ink">
                      {patient.fullName}
                    </p>
                    <span className="font-mono text-xs text-muted">
                      {patient.clinicPatientCode}
                    </span>
                    <span className="text-sm text-muted">
                      {patient.age}y · {genderLabel(patient.gender)}
                    </span>
                  </div>

                  <p className="text-sm text-muted">
                    <span className="tabular-nums">{patient.phone}</span>
                    {patient.nic ? (
                      <>
                        {' · NIC '}
                        <span className="font-mono">{patient.nic}</span>
                      </>
                    ) : null}
                  </p>

                  <p className="truncate text-xs text-muted">
                    {patient.address}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-stretch">
                  <button
                    type="button"
                    onClick={() => onSelectHistory(patient)}
                    className="cp-btn"
                  >
                    <History className="h-4 w-4" aria-hidden="true" />
                    Select / History
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddToQueue(patient)}
                    className="cp-btn-primary"
                  >
                    <ListPlus className="h-4 w-4" aria-hidden="true" />
                    Add to Queue
                  </button>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {patient.allergies.map((allergy) => (
                  <span
                    key={`allergy-${patient.id}-${allergy}`}
                    className="inline-flex max-w-full items-center rounded border border-red-300 bg-red-50 px-2 py-1 text-sm font-semibold whitespace-nowrap text-red-800"
                    title={`Allergy: ${allergy}`}
                  >
                    <span className="truncate">Allergy: {allergy}</span>
                  </span>
                ))}
                {patient.chronicConditions.map((condition) => (
                  <span
                    key={`chronic-${patient.id}-${condition}`}
                    className="inline-flex max-w-full items-center rounded border border-orange-300 bg-orange-50 px-2 py-1 text-sm font-medium whitespace-nowrap text-orange-900"
                    title={condition}
                  >
                    <span className="truncate">{condition}</span>
                  </span>
                ))}
                {patient.allergies.length === 0 &&
                patient.chronicConditions.length === 0 ? (
                  <span className="text-sm text-muted">
                    No allergies or chronic conditions on file
                  </span>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

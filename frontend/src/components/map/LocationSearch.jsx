import { Loader2, MapPin, Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { searchLocations } from '../../services/geocodingService'

const DEBOUNCE_MS = 380

export default function LocationSearch({ onSelectLocation }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(null)
  const [hasSearched, setHasSearched] = useState(false)
  const [isOpen, setIsOpen] = useState(false)

  const containerRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      return undefined
    }

    const controller = new AbortController()
    const timerId = window.setTimeout(async () => {
      setIsLoading(true)
      setError(null)

      try {
        const items = await searchLocations(trimmed, controller.signal)
        if (!controller.signal.aborted) {
          setResults(items)
          setHasSearched(true)
          setIsOpen(true)
        }
      } catch (err) {
        if (!controller.signal.aborted && err?.name !== 'CanceledError') {
          setResults([])
          setHasSearched(true)
          setError('Location search failed. Please check your network and try again.')
          setIsOpen(true)
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }, DEBOUNCE_MS)

    return () => {
      window.clearTimeout(timerId)
      controller.abort()
    }
  }, [query])

  const handleInputChange = (event) => {
    const nextValue = event.target.value
    setQuery(nextValue)

    if (nextValue.trim().length < 2) {
      setResults([])
      setHasSearched(false)
      setError(null)
      setIsLoading(false)
      setIsOpen(false)
    }
  }

  const handleSelect = (location) => {
    setQuery(location.name)
    setIsOpen(false)
    setError(null)
    onSelectLocation?.(location)
  }

  const handleClear = () => {
    setQuery('')
    setResults([])
    setHasSearched(false)
    setError(null)
    setIsLoading(false)
    setIsOpen(false)
  }

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      setIsOpen(false)
    } else if (event.key === 'Enter' && isOpen && results.length > 0) {
      event.preventDefault()
      handleSelect(results[0])
    }
  }

  return (
    <div ref={containerRef} className="relative w-full sm:w-72 md:w-80">
      <label htmlFor="forest-location-search" className="sr-only">
        Search geographical locations or coordinates
      </label>

      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400"
          aria-hidden="true"
        />
        <input
          id="forest-location-search"
          type="text"
          value={query}
          onChange={handleInputChange}
          onFocus={() => {
            if (results.length > 0 || hasSearched || error) {
              setIsOpen(true)
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search places or coordinates..."
          autoComplete="off"
          aria-expanded={isOpen}
          aria-controls="location-search-results"
          aria-autocomplete="list"
          className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-9 pl-10 text-sm text-slate-800 placeholder:text-slate-400 shadow-xs transition focus:border-[#15612B] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
        />

        <div className="absolute right-2.5 flex items-center">
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#15612B]" aria-label="Searching" />
          ) : (
            query && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear location search"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )
          )}
        </div>
      </div>

      {isOpen && (
        <div
          id="location-search-results"
          role="listbox"
          aria-label="Location suggestions"
          className="absolute right-0 left-0 z-50 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg"
        >
          {error ? (
            <div role="alert" className="px-3.5 py-2.5 text-xs text-rose-600">
              {error}
            </div>
          ) : results.length === 0 && hasSearched && !isLoading ? (
            <div className="px-3.5 py-2.5 text-xs text-slate-500">
              No locations found matching &ldquo;{query.trim()}&rdquo;.
            </div>
          ) : (
            results.map((item) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected="false"
                onClick={() => handleSelect(item)}
                className="flex w-full items-start gap-2.5 px-3.5 py-2 text-left transition hover:bg-emerald-50/70 focus:bg-emerald-50 focus:outline-none"
              >
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#15612B]"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-slate-900">
                      {item.name}
                    </span>
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 capitalize">
                      {item.type}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {item.displayName}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

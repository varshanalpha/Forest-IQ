import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Trees,
  X,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import {
  formatAreaHectares,
  formatAreaSqKm,
  formatCentroidCoordinates,
} from '../../utils/geoUtils'

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'

export default function ForestRegistrationModal({
  isOpen,
  selectedPolygon,
  draftForestId,
  formValues,
  fieldErrors,
  submitError,
  isSubmitting,
  lastSubmittedRecord,
  fallbackFocusRef,
  onFieldChange,
  onFieldBlur,
  onSubmit,
  onClose,
}) {
  const modalRef = useRef(null)
  const nameInputRef = useRef(null)
  const errorSummaryRef = useRef(null)
  const closeSuccessButtonRef = useRef(null)
  const previousFocusRef = useRef(null)

  // Effect 1: Capture trigger focus on modal open and restore to a valid, mounted element on close
  useEffect(() => {
    if (!isOpen) return undefined

    previousFocusRef.current = document.activeElement
    const fallbackEl = fallbackFocusRef?.current

    return () => {
      const previousEl = previousFocusRef.current
      if (
        previousEl &&
        previousEl.isConnected &&
        typeof previousEl.focus === 'function'
      ) {
        previousEl.focus()
      } else if (
        fallbackEl &&
        fallbackEl.isConnected &&
        typeof fallbackEl.focus === 'function'
      ) {
        fallbackEl.focus()
      }
      previousFocusRef.current = null
    }
  }, [fallbackFocusRef, isOpen])

  // Effect 2: Manage initial focus for form mode vs. success confirmation mode
  useEffect(() => {
    if (!isOpen) return undefined

    const focusTimer = window.setTimeout(() => {
      if (lastSubmittedRecord) {
        closeSuccessButtonRef.current?.focus()
      } else {
        nameInputRef.current?.focus()
      }
    }, 10)

    return () => window.clearTimeout(focusTimer)
  }, [isOpen, lastSubmittedRecord])

  useEffect(() => {
    if (!isOpen) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (!isSubmitting) {
          event.preventDefault()
          onClose()
        }
        return
      }

      if (event.key === 'Tab' && modalRef.current) {
        const focusable = Array.from(
          modalRef.current.querySelectorAll(FOCUSABLE_SELECTOR)
        )
        if (focusable.length === 0) return

        const first = focusable[0]
        const last = focusable[focusable.length - 1]

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, isSubmitting, onClose])

  if (!isOpen || !selectedPolygon) {
    return null
  }

  const handleFormSubmit = async (event) => {
    event.preventDefault()
    const ok = await onSubmit()
    if (!ok) {
      window.setTimeout(() => {
        if (errorSummaryRef.current) {
          errorSummaryRef.current.focus()
        } else {
          nameInputRef.current?.focus()
        }
      }, 0)
    }
  }

  const handleBackdropClick = (event) => {
    if (event.target === event.currentTarget && !isSubmitting) {
      onClose()
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={handleBackdropClick}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="registration-modal-title"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {lastSubmittedRecord ? (
          <div className="p-6 sm:p-7">
            <div className="flex items-start justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAF7EC] text-[#15612B] ring-1 ring-emerald-200">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close registration modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:ring-2 focus:ring-emerald-500/30 focus:outline-none"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <h2
              id="registration-modal-title"
              className="mt-4 text-xl font-bold tracking-tight text-slate-900"
            >
              Forest Area Registered Successfully
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              The boundary has been recorded in session state and remains active on the
              map.
            </p>

            <dl className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 px-4">
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-xs font-medium text-slate-500">Forest Name</dt>
                <dd className="text-right text-sm font-semibold text-slate-900">
                  {lastSubmittedRecord.name}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-xs font-medium text-slate-500">Forest ID</dt>
                <dd className="truncate font-mono text-xs font-semibold text-slate-800">
                  {lastSubmittedRecord.id}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-xs font-medium text-slate-500">Area (Hectares)</dt>
                <dd className="text-sm font-bold text-[#15612B] tabular-nums">
                  {formatAreaHectares(lastSubmittedRecord.area_hectares)}
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex justify-end">
              <button
                ref={closeSuccessButtonRef}
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-xl bg-[#15612B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#114e22] focus:ring-2 focus:ring-emerald-500/40 focus:outline-none"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleFormSubmit} noValidate>
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-lime-100 text-[#15612B]">
                  <Trees className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="registration-modal-title"
                    className="text-base font-bold tracking-tight text-slate-900"
                  >
                    Register Forest Area
                  </h2>
                  <p className="text-xs text-slate-500">
                    Provide metadata for the selected forest boundary.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                aria-label="Close registration modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:ring-2 focus:ring-emerald-500/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[75vh] space-y-4 overflow-y-auto px-6 py-5">
              {submitError && (
                <div
                  ref={errorSummaryRef}
                  role="alert"
                  tabIndex={-1}
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 focus:ring-2 focus:ring-rose-500/30 focus:outline-none"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                    aria-hidden="true"
                  />
                  <span>{submitError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="forest-name-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Forest Name <span className="text-rose-600">*</span>
                </label>
                <input
                  ref={nameInputRef}
                  id="forest-name-input"
                  name="name"
                  type="text"
                  required
                  value={formValues.name}
                  onChange={(e) => onFieldChange('name', e.target.value)}
                  onBlur={() => onFieldBlur('name')}
                  disabled={isSubmitting}
                  placeholder="e.g., Western Ghats Buffer Zone North"
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={fieldErrors.name ? 'forest-name-error' : undefined}
                  className={`mt-1.5 h-10 w-full rounded-xl border bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:ring-2 focus:outline-none disabled:bg-slate-50 ${
                    fieldErrors.name
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-[#15612B] focus:ring-emerald-500/20'
                  }`}
                />
                {fieldErrors.name && (
                  <p id="forest-name-error" className="mt-1.5 text-xs font-medium text-rose-600">
                    {fieldErrors.name}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="forest-description-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Description{' '}
                  <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <textarea
                  id="forest-description-input"
                  name="description"
                  rows={3}
                  value={formValues.description}
                  onChange={(e) => onFieldChange('description', e.target.value)}
                  disabled={isSubmitting}
                  placeholder="Optional ecological notes, biome details, or monitoring objective..."
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-[#15612B] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none disabled:bg-slate-50"
                />
              </div>

              <section
                aria-label="Selected boundary summary"
                className="rounded-xl border border-slate-200 bg-slate-50/80 p-4"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
                  <span className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
                    Selected Boundary Summary
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-[#EAF7EC] px-2 py-0.5 text-[11px] font-medium text-[#15612B]">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    <span>Valid geometry</span>
                  </span>
                </div>

                <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2.5 text-xs sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <dt className="text-slate-500">Generated Forest ID</dt>
                    <dd className="mt-0.5 truncate font-mono text-[11px] font-semibold text-slate-800">
                      {draftForestId}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-slate-500">Area (Hectares)</dt>
                    <dd className="mt-0.5 font-bold text-[#15612B] tabular-nums">
                      {formatAreaHectares(selectedPolygon.metrics.areaHectares)}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-slate-500">Area (Square Kilometres)</dt>
                    <dd className="mt-0.5 font-bold text-[#15612B] tabular-nums">
                      {formatAreaSqKm(selectedPolygon.metrics.areaSqKm)}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-slate-500">Number of Vertices</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                      {selectedPolygon.metrics.vertexCount}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-slate-500">Centroid (Lat, Lon)</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                      {formatCentroidCoordinates(selectedPolygon.metrics.centroid)}
                    </dd>
                  </div>
                </dl>
              </section>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/50 px-6 py-4">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus:ring-2 focus:ring-slate-300 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#15612B] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#114e22] focus:ring-2 focus:ring-emerald-500/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSubmitting && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                <span>{isSubmitting ? 'Registering...' : 'Register Forest Area'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { formatAreaHectares } from '../../utils/geoUtils'

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'

export default function DeleteForestModal({
  targetForest,
  isDeleting,
  errorMessage,
  onConfirm,
  onCancel,
}) {
  const modalRef = useRef(null)
  const cancelButtonRef = useRef(null)
  const previousFocusRef = useRef(null)

  const isOpen = Boolean(targetForest)

  useEffect(() => {
    if (!isOpen) return undefined

    previousFocusRef.current = document.activeElement
    const focusTimer = window.setTimeout(() => {
      cancelButtonRef.current?.focus()
    }, 10)

    return () => {
      window.clearTimeout(focusTimer)
      const previousEl = previousFocusRef.current
      if (
        previousEl &&
        previousEl.isConnected &&
        typeof previousEl.focus === 'function'
      ) {
        previousEl.focus()
      }
      previousFocusRef.current = null
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (!isDeleting) {
          event.preventDefault()
          onCancel()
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
  }, [isDeleting, isOpen, onCancel])

  if (!targetForest) {
    return null
  }

  const handleBackdropClick = (event) => {
    if (event.target === event.currentTarget && !isDeleting) {
      onCancel()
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
        aria-labelledby="delete-forest-modal-title"
        aria-describedby="delete-forest-modal-desc"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700 ring-1 ring-rose-200">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="delete-forest-modal-title"
                className="text-base font-bold text-slate-900"
              >
                Delete Forest Area
              </h2>
              <p className="text-xs text-slate-500">
                Permanent database removal
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            aria-label="Close delete confirmation dialog"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <p
            id="delete-forest-modal-desc"
            className="text-sm leading-relaxed text-slate-600"
          >
            Are you sure you want to delete{' '}
            <span className="font-semibold text-slate-900">
              {targetForest.name}
            </span>
            ? This action permanently removes the forest boundary and its geospatial
            record from the database and cannot be undone.
          </p>

          <div className="rounded-xl border border-slate-200 bg-slate-50/75 px-3.5 py-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-500">Area</span>
              <span className="font-semibold text-slate-800 tabular-nums">
                {formatAreaHectares(Number(targetForest.area_hectares))}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="font-medium text-slate-500">UUID</span>
              <span className="truncate font-mono text-[11px] text-slate-600">
                {targetForest.id}
              </span>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
            >
              <p className="font-semibold">Unable to delete forest area</p>
              <p className="mt-0.5 text-rose-700">{errorMessage}</p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/60 px-6 py-4">
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-800 focus:ring-2 focus:ring-rose-500/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isDeleting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Deleting...</span>
              </>
            ) : (
              <>
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{errorMessage ? 'Retry Delete' : 'Delete Permanently'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

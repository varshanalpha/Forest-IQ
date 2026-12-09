import { AlertTriangle, Trash2, X } from 'lucide-react'
import { useEffect, useRef } from 'react'

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'

export default function DeleteEditingPolygonModal({
  isOpen,
  forestName,
  onConfirm,
  onCancel,
}) {
  const modalRef = useRef(null)
  const cancelButtonRef = useRef(null)
  const previousFocusRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return undefined

    previousFocusRef.current = document.activeElement
    const timer = window.setTimeout(() => {
      cancelButtonRef.current?.focus()
    }, 10)

    return () => {
      window.clearTimeout(timer)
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
        event.preventDefault()
        onCancel()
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
  }, [isOpen, onCancel])

  if (!isOpen) {
    return null
  }

  const handleBackdropClick = (event) => {
    if (event.target === event.currentTarget) {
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
        aria-labelledby="delete-editing-polygon-title"
        aria-describedby="delete-editing-polygon-desc"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="delete-editing-polygon-title"
                className="text-base font-bold text-slate-900"
              >
                Remove Editing Polygon
              </h2>
              {forestName && (
                <p className="max-w-[240px] truncate text-xs text-slate-500">
                  {forestName}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Close polygon removal dialog"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-6 py-5">
          <p
            id="delete-editing-polygon-desc"
            className="text-sm leading-relaxed text-slate-700"
          >
            Delete the current polygon from the editing canvas? You can draw a
            replacement boundary before saving.
          </p>
          <p className="rounded-xl border border-slate-200 bg-slate-50/75 px-3.5 py-2.5 text-xs text-slate-600">
            Your saved database record in Registered Areas will not be deleted
            or modified unless you draw a replacement boundary and click Save
            Changes.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/60 px-6 py-4">
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Keep Polygon
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-800 focus:ring-2 focus:ring-rose-500/40 focus:outline-none"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Delete Polygon</span>
          </button>
        </div>
      </div>
    </div>
  )
}

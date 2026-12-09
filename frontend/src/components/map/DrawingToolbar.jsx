import { Layers, MousePointer, Pentagon, Trash2, XCircle } from 'lucide-react'

export default function DrawingToolbar({
  isDrawing,
  isEditing,
  hasPolygons,
  hasSelection,
  onDrawPolygon,
  onEditPolygon,
  onDeleteSelected,
  onClearAll,
  onExitDrawingMode,
}) {
  const isInActiveMode = isDrawing || isEditing

  return (
    <div
      role="toolbar"
      aria-label="Polygon drawing tools"
      className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 p-1.5 shadow-md backdrop-blur-sm"
    >
      <button
        type="button"
        onClick={onDrawPolygon}
        aria-pressed={isDrawing}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
          isDrawing
            ? 'bg-[#114e22] text-white ring-2 ring-lime-400/70'
            : 'bg-[#15612B] text-white hover:bg-[#114e22]'
        }`}
      >
        <Pentagon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Draw Polygon</span>
      </button>

      <button
        type="button"
        onClick={onEditPolygon}
        disabled={!hasPolygons}
        aria-pressed={isEditing}
        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition sm:text-sm ${
          isEditing
            ? 'border border-emerald-300 bg-[#EAF7EC] text-[#15612B]'
            : 'text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent'
        }`}
      >
        <MousePointer className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Edit</span>
      </button>

      <button
        type="button"
        onClick={onDeleteSelected}
        disabled={!hasSelection}
        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent sm:text-sm"
      >
        <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Delete</span>
      </button>

      <button
        type="button"
        onClick={onClearAll}
        disabled={!hasPolygons}
        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent sm:text-sm"
      >
        <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Clear All</span>
      </button>

      {isInActiveMode && (
        <button
          type="button"
          onClick={onExitDrawingMode}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 sm:text-sm"
        >
          <XCircle className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          <span>Exit Mode</span>
        </button>
      )}
    </div>
  )
}

import {
  Compass,
  Globe,
  LocateFixed,
  Minus,
  Navigation,
  Plus,
  X,
} from 'lucide-react'

export default function MapControls({
  isDrawing,
  hasSelection,
  showDrawingToggle = true,
  canClearSelection = true,
  onToggleDrawingMode,
  onZoomIn,
  onZoomOut,
  onResetNorth,
  onCurrentLocation,
  onResetView,
  onClearSelection,
}) {
  return (
    <div
      aria-label="Map navigation controls"
      className="flex flex-col gap-2"
    >
      {showDrawingToggle && (
        <button
          type="button"
          onClick={onToggleDrawingMode}
          aria-label={isDrawing ? 'Exit drawing mode' : 'Toggle polygon drawing mode'}
          aria-pressed={isDrawing}
          title={isDrawing ? 'Exit drawing mode' : 'Toggle drawing mode'}
          className={`flex h-9 w-9 items-center justify-center rounded-lg border shadow-md transition ${
            isDrawing
              ? 'border-[#15612B] bg-[#15612B] text-white'
              : 'border-slate-200/90 bg-white/95 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Navigation className="h-4 w-4" aria-hidden="true" />
        </button>
      )}

      <div className="flex flex-col overflow-hidden rounded-lg border border-slate-200/90 bg-white/95 shadow-md">
        <button
          type="button"
          onClick={onZoomIn}
          aria-label="Zoom in"
          title="Zoom in"
          className="flex h-9 w-9 items-center justify-center border-b border-slate-200 text-slate-700 transition hover:bg-slate-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onZoomOut}
          aria-label="Zoom out"
          title="Zoom out"
          className="flex h-9 w-9 items-center justify-center text-slate-700 transition hover:bg-slate-50"
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-col overflow-hidden rounded-lg border border-slate-200/90 bg-white/95 shadow-md">
        <button
          type="button"
          onClick={onResetNorth}
          aria-label="Reset north and bearing"
          title="Reset north / bearing"
          className="flex h-9 w-9 items-center justify-center border-b border-slate-200 text-slate-700 transition hover:bg-slate-50"
        >
          <Compass className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onCurrentLocation}
          aria-label="Center on current location"
          title="Center on current location"
          className="flex h-9 w-9 items-center justify-center border-b border-slate-200 text-slate-700 transition hover:bg-slate-50"
        >
          <LocateFixed className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onResetView}
          aria-label="Reset map view"
          title="Reset global map view"
          className="flex h-9 w-9 items-center justify-center text-slate-700 transition hover:bg-slate-50"
        >
          <Globe className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <button
        type="button"
        onClick={onClearSelection}
        disabled={!hasSelection || !canClearSelection}
        aria-label="Clear selected boundary"
        title="Clear selection"
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200/90 bg-white/95 text-slate-700 shadow-md transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-white/95"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}

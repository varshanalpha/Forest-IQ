import { AlertCircle, Loader2, X } from 'lucide-react'
import DrawingToolbar from './DrawingToolbar'
import MapControls from './MapControls'
import MapStyleSwitcher from './MapStyleSwitcher'
import PolygonLayer from './PolygonLayer'

export default function ForestMap({
  containerRef,
  mapRef,
  mapStyleId,
  styleVersion,
  isMapReady,
  isMapLoading,
  mapError,
  drawMode,
  isDrawing,
  isEditing,
  polygons,
  selectedPolygon,
  validationError,
  onSelectStyle,
  onStartDrawing,
  onStartEditing,
  onDeleteSelected,
  onClearAll,
  onExitDrawingMode,
  onToggleDrawingMode,
  onZoomIn,
  onZoomOut,
  onResetNorth,
  onCurrentLocation,
  onResetView,
  onClearSelection,
  onDismissError,
}) {
  const activeError = validationError || mapError

  return (
    <div className="relative h-full min-h-[420px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 shadow-sm">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Interactive global satellite forest map"
      />

      <PolygonLayer
        mapRef={mapRef}
        isMapReady={isMapReady}
        styleVersion={styleVersion}
        selectedPolygon={selectedPolygon}
        isEditing={isEditing}
      />

      {isMapLoading && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-slate-950/25 backdrop-blur-[1px]"
        >
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white/95 px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-lg">
            <Loader2 className="h-4 w-4 animate-spin text-[#15612B]" aria-hidden="true" />
            <span>Loading map imagery...</span>
          </div>
        </div>
      )}

      {/* Top-left floating drawing toolbar */}
      <div className="pointer-events-none absolute top-3.5 right-14 left-3.5 z-10 flex flex-col items-start gap-2">
        <div className="pointer-events-auto">
          <DrawingToolbar
            drawMode={drawMode}
            isDrawing={isDrawing}
            isEditing={isEditing}
            hasPolygons={polygons.length > 0}
            hasSelection={Boolean(selectedPolygon)}
            onDrawPolygon={onStartDrawing}
            onEditPolygon={onStartEditing}
            onDeleteSelected={onDeleteSelected}
            onClearAll={onClearAll}
            onExitDrawingMode={onExitDrawingMode}
          />
        </div>

        {(isDrawing || isEditing) && (
          <div className="pointer-events-auto rounded-lg border border-emerald-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm backdrop-blur-sm">
            {isDrawing
              ? 'Click on the map to place polygon vertices. Double-click or click the first vertex to finish.'
              : 'Drag white vertex handles to reshape, or click lime midpoints to add vertices. Click outside when done.'}
          </div>
        )}

        {activeError && (
          <div
            role="alert"
            className="pointer-events-auto flex max-w-md items-start gap-2 rounded-xl border border-rose-200 bg-white/95 px-3.5 py-2.5 text-xs font-medium text-rose-700 shadow-md backdrop-blur-sm"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span className="flex-1">{activeError}</span>
            <button
              type="button"
              onClick={onDismissError}
              aria-label="Dismiss error message"
              className="rounded p-0.5 text-rose-400 hover:bg-rose-50 hover:text-rose-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Top-right floating map controls */}
      <div className="absolute top-3.5 right-3.5 z-10">
        <MapControls
          isDrawing={isDrawing}
          hasSelection={Boolean(selectedPolygon)}
          onToggleDrawingMode={onToggleDrawingMode}
          onZoomIn={onZoomIn}
          onZoomOut={onZoomOut}
          onResetNorth={onResetNorth}
          onCurrentLocation={onCurrentLocation}
          onResetView={onResetView}
          onClearSelection={onClearSelection}
        />
      </div>

      {/* Bottom-left basemap style switcher (cleared above ScaleControl) */}
      <div className="absolute bottom-11 left-3 z-10 max-w-[calc(100%-1.5rem)]">
        <MapStyleSwitcher
          activeStyleId={mapStyleId}
          disabled={!isMapReady || isMapLoading}
          onSelectStyle={onSelectStyle}
        />
      </div>
    </div>
  )
}

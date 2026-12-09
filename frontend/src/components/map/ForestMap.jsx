import { AlertCircle, Check, Loader2, Lock, Pencil, X } from 'lucide-react'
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
  savedForests,
  selectedSavedId,
  editingSavedForest,
  isSavingEdit,
  draftPolygons,
  selectedPolygon,
  validationError,
  onSelectStyle,
  onSelectSavedPolygon,
  onStartDrawing,
  onStartEditing,
  onDeleteSelected,
  onClearAll,
  onExitDrawingMode,
  onToggleDrawingMode,
  onSaveSavedEdit,
  onCancelSavedEdit,
  onZoomIn,
  onZoomOut,
  onResetNorth,
  onCurrentLocation,
  onResetView,
  onClearSelection,
  onDismissError,
}) {
  const activeError = validationError || mapError
  const isEditingSaved = Boolean(editingSavedForest)
  const isViewingSaved = Boolean(selectedSavedId) && !isEditingSaved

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
        savedForests={savedForests}
        selectedSavedId={selectedSavedId}
        hiddenSavedId={editingSavedForest?.forestId || null}
        selectedPolygon={selectedPolygon}
        isEditing={isEditing || isEditingSaved}
        isInteractiveSelectionAllowed={!isDrawing && !isEditingSaved}
        onSelectSavedPolygon={onSelectSavedPolygon}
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

      {/* Top-left floating mode toolbar */}
      <div className="pointer-events-none absolute top-3.5 right-14 left-3.5 z-10 flex flex-col items-start gap-2">
        {isEditingSaved ? (
          <div
            role="toolbar"
            aria-label="Saved forest area editing controls"
            className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-white/95 p-1.5 shadow-md backdrop-blur-sm"
          >
            <div className="flex items-center gap-1.5 rounded-lg bg-[#EAF7EC] px-2.5 py-1 text-xs font-semibold text-[#15612B]">
              <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="max-w-[180px] truncate">
                Editing: {editingSavedForest.name || editingSavedForest.originalRecord?.name}
              </span>
            </div>

            <button
              type="button"
              onClick={onSaveSavedEdit}
              disabled={isSavingEdit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#15612B] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#114e22] disabled:cursor-not-allowed disabled:opacity-65"
            >
              {isSavingEdit ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save Changes</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onCancelSavedEdit}
              disabled={isSavingEdit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          </div>
        ) : isViewingSaved ? (
          <div
            aria-label="Registered forest view mode indicator"
            className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-emerald-200/90 bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#15612B] shadow-md backdrop-blur-sm"
          >
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>View Mode • Boundary locked</span>
          </div>
        ) : (
          <div className="pointer-events-auto">
            <DrawingToolbar
              drawMode={drawMode}
              isDrawing={isDrawing}
              isEditing={isEditing}
              hasPolygons={draftPolygons.length > 0}
              hasSelection={Boolean(selectedPolygon)}
              onDrawPolygon={onStartDrawing}
              onEditPolygon={onStartEditing}
              onDeleteSelected={onDeleteSelected}
              onClearAll={onClearAll}
              onExitDrawingMode={onExitDrawingMode}
            />
          </div>
        )}

        {isEditingSaved && (
          <div className="pointer-events-auto rounded-lg border border-emerald-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm backdrop-blur-sm">
            Drag white vertex handles to reshape, click lime midpoints to add vertices, or
            select a vertex and press Delete to remove.
          </div>
        )}

        {!isEditingSaved && !isViewingSaved && (isDrawing || isEditing) && (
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
          showDrawingToggle={!isViewingSaved && !isEditingSaved}
          canClearSelection={!isEditingSaved}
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

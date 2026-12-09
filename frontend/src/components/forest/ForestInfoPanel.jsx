import {
  AlertCircle,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Crosshair,
  Layers,
  Loader2,
  Lock,
  MapPin,
  Pencil,
  Pentagon,
  Save,
  SquareDashed,
  Trees,
  X,
} from 'lucide-react'
import { FOREST_EDIT_STATES } from '../../constants/mapConfig'
import {
  formatAreaHectares,
  formatAreaSqKm,
  formatCentroidCoordinates,
} from '../../utils/geoUtils'
import GeoJSONViewer from './GeoJSONViewer'

export default function ForestInfoPanel({
  panelRef,
  selectedPolygon,
  selectedRegisteredRecord,
  isEditingDraft,
  isEditingSaved,
  editState,
  editingSavedForest,
  editSaveError,
  isSavingEdit,
  updateSuccessMessage,
  isLoadingSaved,
  loadError,
  isMobileOpen,
  isMapReady = true,
  onCloseMobile,
  onStartDrawing,
  onOpenRegistration,
  onEnterEditMode,
  onEditFieldChange,
  onStartReplacementDraw,
  onSaveEdit,
  onCancelEdit,
  onDismissUpdateSuccess,
}) {
  const isRegistered = Boolean(selectedRegisteredRecord)
  const isAnyEditing = isEditingDraft || isEditingSaved
  const hasEditablePolygon = Boolean(selectedPolygon?.feature && selectedPolygon?.metrics)
  const isPolygonRemoved = editState === FOREST_EDIT_STATES.POLYGON_REMOVED
  const isDrawingReplacement =
    editState === FOREST_EDIT_STATES.DRAWING_REPLACEMENT

  let boundaryStatusLabel = selectedPolygon?.status || 'Draft boundary'
  if (isEditingSaved) {
    if (isDrawingReplacement) {
      boundaryStatusLabel = 'Drawing replacement'
    } else if (isPolygonRemoved) {
      boundaryStatusLabel = 'Polygon removed'
    } else if (editState === FOREST_EDIT_STATES.EDITING_REPLACEMENT) {
      boundaryStatusLabel = 'Replacement draft'
    } else {
      boundaryStatusLabel = 'Editing boundary'
    }
  } else if (isEditingDraft) {
    boundaryStatusLabel = 'Editing vertices'
  } else if (isRegistered) {
    boundaryStatusLabel = 'Registered'
  }

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-label="Selected forest area details"
      className={`flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm focus:ring-2 focus:ring-emerald-500/30 focus:outline-none xl:static xl:flex xl:w-84 xl:shrink-0 xl:overflow-y-auto ${isMobileOpen
        ? 'fixed right-4 bottom-4 left-4 z-30 max-h-[75vh] overflow-y-auto shadow-xl sm:left-auto sm:w-96 xl:max-h-none xl:shadow-sm'
        : 'hidden xl:flex'
        }`}
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-lime-100 text-[#15612B]">
            <MapPin className="h-4 w-4" aria-hidden="true" />
          </div>
          <h2 className="text-base font-bold tracking-tight text-slate-900">
            Selected Forest Area
          </h2>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close forest area details"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 xl:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {isLoadingSaved && (
        <p className="mt-3 text-xs text-slate-500">
          Loading saved forest boundaries...
        </p>
      )}

      {loadError && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          {loadError}
        </div>
      )}

      {updateSuccessMessage && (
        <div
          role="status"
          aria-live="polite"
          className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-[#EAF7EC] px-3 py-2 text-xs font-semibold text-[#15612B]"
        >
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{updateSuccessMessage}</span>
          </div>
          <button
            type="button"
            onClick={onDismissUpdateSuccess}
            aria-label="Dismiss update notification"
            className="rounded p-0.5 text-[#15612B]/70 hover:bg-emerald-200/50 hover:text-[#15612B]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {selectedPolygon ? (
        <div className="mt-4 flex flex-1 flex-col">
          <div className="flex items-center justify-between gap-2 py-1">
            <span className="text-xs font-medium text-slate-500">Polygon ID</span>
            <span className="max-w-[180px] truncate rounded-md bg-slate-100 px-2 py-0.5 text-xs font-mono font-semibold text-slate-800">
              {selectedPolygon.id}
            </span>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 py-1">
            <span className="text-xs font-medium text-slate-500">Boundary Status</span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                isPolygonRemoved
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : isEditingSaved
                    ? 'border-amber-200/80 bg-amber-50 text-amber-800'
                    : isAnyEditing || isRegistered
                      ? 'border-emerald-200 bg-[#EAF7EC] text-[#15612B]'
                      : 'border-amber-200/80 bg-amber-50 text-amber-800'
              }`}
            >
              {isRegistered && !isEditingSaved ? (
                <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
              ) : (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isPolygonRemoved
                      ? 'bg-rose-500'
                      : isEditingDraft
                        ? 'bg-emerald-500'
                        : 'bg-amber-400'
                  }`}
                  aria-hidden="true"
                />
              )}
              {boundaryStatusLabel}
            </span>
          </div>

          {isEditingSaved && editingSavedForest ? (
            <div className="mt-3 space-y-2.5 rounded-xl border border-emerald-200 bg-[#EAF7EC]/40 p-3">
              <div>
                <label
                  htmlFor="edit-forest-name"
                  className="block text-[11px] font-semibold text-slate-700"
                >
                  Forest Name <span className="text-rose-600">*</span>
                </label>
                <input
                  id="edit-forest-name"
                  type="text"
                  value={editingSavedForest.name}
                  disabled={isSavingEdit}
                  maxLength={150}
                  onChange={(e) => onEditFieldChange('name', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-[#15612B] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none disabled:bg-slate-100"
                />
                {editingSavedForest.fieldErrors?.name && (
                  <p className="mt-1 text-[11px] font-medium text-rose-600">
                    {editingSavedForest.fieldErrors.name}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="edit-forest-description"
                  className="block text-[11px] font-semibold text-slate-700"
                >
                  Description
                </label>
                <textarea
                  id="edit-forest-description"
                  rows={2}
                  value={editingSavedForest.description}
                  disabled={isSavingEdit}
                  maxLength={5000}
                  onChange={(e) => onEditFieldChange('description', e.target.value)}
                  placeholder="Optional boundary notes..."
                  className="mt-1 w-full resize-none rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#15612B] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none disabled:bg-slate-100"
                />
              </div>
            </div>
          ) : (
            selectedRegisteredRecord && (
              <div className="mt-3 rounded-xl border border-emerald-200/80 bg-[#EAF7EC]/70 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#15612B]">
                  <BookmarkCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{selectedRegisteredRecord.name}</span>
                </div>
                {selectedRegisteredRecord.description && (
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {selectedRegisteredRecord.description}
                  </p>
                )}
                <p className="mt-1.5 truncate font-mono text-[11px] text-slate-500">
                  ID: {selectedRegisteredRecord.id}
                </p>
              </div>
            )
          )}

          {hasEditablePolygon ? (
            <>
              <div className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
                <div className="flex items-center gap-3.5 py-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-600 ring-1 ring-slate-200/70">
                    <SquareDashed className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">Area (Hectares)</p>
                    <p className="mt-0.5 text-lg font-bold tracking-tight text-[#15612B] tabular-nums">
                      {formatAreaHectares(selectedPolygon.metrics.areaHectares)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3.5 py-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-600 ring-1 ring-slate-200/70">
                    <Layers className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Area (Square Kilometres)
                    </p>
                    <p className="mt-0.5 text-lg font-bold tracking-tight text-[#15612B] tabular-nums">
                      {formatAreaSqKm(selectedPolygon.metrics.areaSqKm)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3.5 py-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-600 ring-1 ring-slate-200/70">
                    <Pentagon className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">Number of Vertices</p>
                    <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                      {selectedPolygon.metrics.vertexCount}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3.5 py-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-600 ring-1 ring-slate-200/70">
                    <Crosshair className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500">
                      Centroid (Lat, Lon)
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                      {formatCentroidCoordinates(selectedPolygon.metrics.centroid)}
                    </p>
                  </div>
                </div>
              </div>

              <GeoJSONViewer feature={selectedPolygon.feature} />
            </>
          ) : (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#15612B] ring-1 ring-amber-200">
                <Pentagon className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="mt-2.5 text-xs font-semibold text-slate-900">
                {isDrawingReplacement
                  ? 'Drawing Replacement Boundary'
                  : 'Boundary Removed from Canvas'}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {isDrawingReplacement
                  ? 'Place at least 3 distinct vertices on the map and close the polygon to recalculate metrics.'
                  : 'Draw a replacement polygon boundary before saving changes. Your original saved record remains unchanged until saved.'}
              </p>
              {isPolygonRemoved && (
                <button
                  type="button"
                  onClick={onStartReplacementDraw}
                  disabled={isSavingEdit}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#15612B] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#114e22] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Pentagon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Draw Polygon</span>
                </button>
              )}
            </div>
          )}

          <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
            {isEditingSaved ? (
              <>
                {editSaveError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />
                    <span>{editSaveError}</span>
                  </div>
                )}

                {(isPolygonRemoved || isDrawingReplacement) && !editSaveError && (
                  <p
                    role="status"
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-600"
                  >
                    Save Changes requires a valid replacement polygon boundary.
                  </p>
                )}

                <button
                  type="button"
                  onClick={onSaveEdit}
                  disabled={isSavingEdit || !hasEditablePolygon || isDrawingReplacement}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#15612B] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#114e22] focus:ring-2 focus:ring-emerald-500/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {isSavingEdit ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onCancelEdit}
                  disabled={isSavingEdit}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Cancel Editing</span>
                </button>
              </>
            ) : isRegistered ? (
              <>
                <div
                  aria-label="Forest area registered"
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-[#EAF7EC] px-4 py-2.5 text-sm font-semibold text-[#15612B]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Forest Area Registered</span>
                </div>

                <button
                  type="button"
                  onClick={onEnterEditMode}
                  disabled={!isMapReady}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#15612B] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#114e22] focus:ring-2 focus:ring-emerald-500/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Edit Forest Area</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onOpenRegistration}
                  disabled={isEditingDraft}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#15612B] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#114e22] focus:ring-2 focus:ring-emerald-500/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Save Forest Area</span>
                </button>
                {isEditingDraft && (
                  <p className="mt-1.5 text-center text-[11px] text-slate-500">
                    Finish vertex editing before saving this boundary.
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAF7EC] text-[#15612B]">
            <Trees className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-sm font-semibold text-slate-900">
            No Forest Boundary Selected
          </h3>
          <p className="mt-1.5 max-w-[230px] text-xs leading-relaxed text-slate-500">
            Navigate to a forest region and draw a polygon boundary to calculate geodesic
            area and inspect GeoJSON geometry.
          </p>
          <button
            type="button"
            onClick={() => {
              onCloseMobile?.()
              onStartDrawing?.()
            }}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#15612B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#114e22]"
          >
            <Pentagon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Start Drawing</span>
          </button>
        </div>
      )}
    </aside>
  )
}

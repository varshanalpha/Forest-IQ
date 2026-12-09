import { useCallback, useEffect, useRef, useState } from 'react'
import ForestInfoPanel from '../components/forest/ForestInfoPanel'
import ForestRegistrationModal from '../components/forest/ForestRegistrationModal'
import Header from '../components/layout/Header'
import Sidebar from '../components/layout/Sidebar'
import ForestMap from '../components/map/ForestMap'
import { useForestMap } from '../hooks/useForestMap'
import { useForestRegistration } from '../hooks/useForestRegistration'
import { usePolygonDrawing } from '../hooks/usePolygonDrawing'

export default function ForestAreaPage() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isInfoPanelOpen, setIsInfoPanelOpen] = useState(false)

  const infoPanelRef = useRef(null)
  const registrationCallbacksRef = useRef({})

  const {
    containerRef,
    mapRef,
    mapStyleId,
    isMapReady,
    isMapLoading,
    mapError,
    styleVersion,
    changeMapStyle,
    zoomIn,
    zoomOut,
    resetNorth,
    resetView,
    centerOnCurrentLocation,
    flyToLocation,
    dismissMapError,
  } = useForestMap()

  const handlePolygonUpdatedProxy = useCallback((drawId, record) => {
    registrationCallbacksRef.current.onPolygonUpdated?.(drawId, record)
  }, [])

  const handlePolygonsDeletedProxy = useCallback((deletedIds) => {
    registrationCallbacksRef.current.onPolygonsDeleted?.(deletedIds)
  }, [])

  const handlePolygonsClearedProxy = useCallback(() => {
    registrationCallbacksRef.current.onPolygonsCleared?.()
  }, [])

  const {
    drawMode,
    polygons,
    selectedPolygon,
    validationError,
    isDrawing,
    isEditing,
    prepareForStyleChange,
    restoreAfterStyleChange,
    startDrawing,
    startEditing,
    exitDrawingMode,
    toggleDrawingMode,
    deleteSelected,
    clearAll,
    clearSelection,
    selectPolygon,
    markPolygonRegistered,
    dismissError: dismissDrawError,
  } = usePolygonDrawing({
    mapRef,
    isMapReady,
    onPolygonUpdated: handlePolygonUpdatedProxy,
    onPolygonsDeleted: handlePolygonsDeletedProxy,
    onPolygonsCleared: handlePolygonsClearedProxy,
  })

  const {
    isModalOpen,
    draftForestId,
    formValues,
    fieldErrors,
    submitError,
    isSubmitting,
    registeredByDrawId,
    selectedRegisteredRecord,
    lastSubmittedRecord,
    openModal,
    closeModal,
    handleFieldChange,
    handleFieldBlur,
    handlePolygonUpdated,
    handlePolygonsDeleted,
    handlePolygonsCleared,
    submitRegistration,
  } = useForestRegistration({
    selectedPolygon,
    markPolygonRegistered,
  })

  useEffect(() => {
    registrationCallbacksRef.current = {
      onPolygonUpdated: handlePolygonUpdated,
      onPolygonsDeleted: handlePolygonsDeleted,
      onPolygonsCleared: handlePolygonsCleared,
    }
  }, [handlePolygonUpdated, handlePolygonsDeleted, handlePolygonsCleared])

  const handleSelectStyle = useCallback(
    (nextStyleId) => {
      changeMapStyle(nextStyleId, {
        onBeforeStyleChange: prepareForStyleChange,
        onAfterStyleLoad: restoreAfterStyleChange,
      })
    },
    [changeMapStyle, prepareForStyleChange, restoreAfterStyleChange]
  )

  const handleDismissError = useCallback(() => {
    dismissDrawError()
    dismissMapError()
  }, [dismissDrawError, dismissMapError])

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50 text-slate-900">
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          selectedPolygon={selectedPolygon}
          polygonCount={polygons.length}
          isInfoPanelOpen={isInfoPanelOpen}
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
          onToggleInfoPanel={() => setIsInfoPanelOpen((prev) => !prev)}
          onSelectLocation={flyToLocation}
        />

        <main className="flex min-h-0 flex-1 flex-col gap-4 p-4 sm:p-5 xl:flex-row">
          <div className="min-h-0 flex-1">
            <ForestMap
              containerRef={containerRef}
              mapRef={mapRef}
              mapStyleId={mapStyleId}
              styleVersion={styleVersion}
              isMapReady={isMapReady}
              isMapLoading={isMapLoading}
              mapError={mapError}
              drawMode={drawMode}
              isDrawing={isDrawing}
              isEditing={isEditing}
              polygons={polygons}
              selectedPolygon={selectedPolygon}
              validationError={validationError}
              onSelectStyle={handleSelectStyle}
              onStartDrawing={startDrawing}
              onStartEditing={startEditing}
              onDeleteSelected={deleteSelected}
              onClearAll={clearAll}
              onExitDrawingMode={exitDrawingMode}
              onToggleDrawingMode={toggleDrawingMode}
              onZoomIn={zoomIn}
              onZoomOut={zoomOut}
              onResetNorth={resetNorth}
              onCurrentLocation={centerOnCurrentLocation}
              onResetView={resetView}
              onClearSelection={clearSelection}
              onDismissError={handleDismissError}
            />
          </div>

          <ForestInfoPanel
            panelRef={infoPanelRef}
            polygons={polygons}
            selectedPolygon={selectedPolygon}
            registeredByDrawId={registeredByDrawId}
            selectedRegisteredRecord={selectedRegisteredRecord}
            isEditing={isEditing}
            isMobileOpen={isInfoPanelOpen}
            onCloseMobile={() => setIsInfoPanelOpen(false)}
            onSelectPolygon={selectPolygon}
            onStartDrawing={startDrawing}
            onOpenRegistration={openModal}
          />
        </main>
      </div>

      <ForestRegistrationModal
        isOpen={isModalOpen}
        selectedPolygon={selectedPolygon}
        draftForestId={draftForestId}
        formValues={formValues}
        fieldErrors={fieldErrors}
        submitError={submitError}
        isSubmitting={isSubmitting}
        lastSubmittedRecord={lastSubmittedRecord}
        fallbackFocusRef={infoPanelRef}
        onFieldChange={handleFieldChange}
        onFieldBlur={handleFieldBlur}
        onSubmit={submitRegistration}
        onClose={closeModal}
      />
    </div>
  )
}

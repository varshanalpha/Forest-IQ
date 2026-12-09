import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import ForestInfoPanel from '../components/forest/ForestInfoPanel'
import ForestRegistrationModal from '../components/forest/ForestRegistrationModal'
import Header from '../components/layout/Header'
import Sidebar from '../components/layout/Sidebar'
import ForestMap from '../components/map/ForestMap'
import { useForestMap } from '../hooks/useForestMap'
import { useForestRegistration } from '../hooks/useForestRegistration'
import { usePolygonDrawing } from '../hooks/usePolygonDrawing'

export default function ForestAreaPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isInfoPanelOpen, setIsInfoPanelOpen] = useState(false)

  const infoPanelRef = useRef(null)
  const registrationCallbacksRef = useRef({})
  const markPolygonRegisteredRef = useRef(null)
  const handledFocusKeyRef = useRef(null)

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
    fitPolygonBounds,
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

  const markPolygonRegisteredProxy = useCallback((oldDrawId, savedRecord) => {
    markPolygonRegisteredRef.current?.(oldDrawId, savedRecord)
  }, [])

  const {
    isModalOpen,
    formValues,
    fieldErrors,
    submitError,
    isSubmitting,
    isLoadingSaved,
    loadError,
    registeredForests,
    registeredByDrawId,
    lastSubmittedRecord,
    openModal: openRegistrationModal,
    closeModal,
    handleFieldChange,
    handleFieldBlur,
    handlePolygonUpdated,
    handlePolygonsDeleted,
    handlePolygonsCleared,
    submitRegistration: submitRegistrationInternal,
  } = useForestRegistration({
    markPolygonRegistered: markPolygonRegisteredProxy,
  })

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
    savedRecords: registeredForests,
    onPolygonUpdated: handlePolygonUpdatedProxy,
    onPolygonsDeleted: handlePolygonsDeletedProxy,
    onPolygonsCleared: handlePolygonsClearedProxy,
  })

  useEffect(() => {
    markPolygonRegisteredRef.current = markPolygonRegistered
  }, [markPolygonRegistered])

  useEffect(() => {
    registrationCallbacksRef.current = {
      onPolygonUpdated: handlePolygonUpdated,
      onPolygonsDeleted: handlePolygonsDeleted,
      onPolygonsCleared: handlePolygonsCleared,
    }
  }, [handlePolygonUpdated, handlePolygonsDeleted, handlePolygonsCleared])

  const selectedRegisteredRecord = selectedPolygon?.drawId
    ? registeredByDrawId[selectedPolygon.drawId] || null
    : null

  const openModal = useCallback(() => {
    if (!selectedPolygon) return
    openRegistrationModal(selectedPolygon)
  }, [openRegistrationModal, selectedPolygon])

  const submitRegistration = useCallback(
    () => submitRegistrationInternal(selectedPolygon),
    [selectedPolygon, submitRegistrationInternal]
  )

  const handleSelectStyle = useCallback(
    (nextStyleId) => {
      changeMapStyle(nextStyleId, {
        onBeforeStyleChange: prepareForStyleChange,
        onAfterStyleLoad: restoreAfterStyleChange,
      })
    },
    [changeMapStyle, prepareForStyleChange, restoreAfterStyleChange]
  )

  const focusForestId = location.state?.focusForestId || null

  useEffect(() => {
    if (!focusForestId || !isMapReady) return

    const focusKey = `${location.key}:${focusForestId}`
    if (handledFocusKeyRef.current === focusKey) return

    const target = polygons.find((item) => item.drawId === focusForestId)
    if (!target) return

    handledFocusKeyRef.current = focusKey

    const rafId = window.requestAnimationFrame(() => {
      selectPolygon(target.drawId)
      if (target.feature) {
        fitPolygonBounds(target.feature)
      }
      navigate(location.pathname, { replace: true, state: null })
    })

    return () => window.cancelAnimationFrame(rafId)
  }, [
    fitPolygonBounds,
    focusForestId,
    isMapReady,
    location.key,
    location.pathname,
    navigate,
    polygons,
    selectPolygon,
  ])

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
            selectedPolygon={selectedPolygon}
            selectedRegisteredRecord={selectedRegisteredRecord}
            isEditing={isEditing}
            isLoadingSaved={isLoadingSaved}
            loadError={loadError}
            isMobileOpen={isInfoPanelOpen}
            onCloseMobile={() => setIsInfoPanelOpen(false)}
            onStartDrawing={startDrawing}
            onOpenRegistration={openModal}
          />
        </main>
      </div>

      <ForestRegistrationModal
        isOpen={isModalOpen}
        selectedPolygon={selectedPolygon}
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

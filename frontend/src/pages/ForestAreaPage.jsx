import { useCallback, useState } from 'react'
import ForestInfoPanel from '../components/forest/ForestInfoPanel'
import Header from '../components/layout/Header'
import Sidebar from '../components/layout/Sidebar'
import ForestMap from '../components/map/ForestMap'
import { useForestMap } from '../hooks/useForestMap'
import { usePolygonDrawing } from '../hooks/usePolygonDrawing'

export default function ForestAreaPage() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isInfoPanelOpen, setIsInfoPanelOpen] = useState(false)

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
    dismissError: dismissDrawError,
  } = usePolygonDrawing({ mapRef, isMapReady })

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
            polygons={polygons}
            selectedPolygon={selectedPolygon}
            isEditing={isEditing}
            isMobileOpen={isInfoPanelOpen}
            onCloseMobile={() => setIsInfoPanelOpen(false)}
            onSelectPolygon={selectPolygon}
            onStartDrawing={startDrawing}
          />
        </main>
      </div>
    </div>
  )
}

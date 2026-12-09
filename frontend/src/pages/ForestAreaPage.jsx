import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import ForestInfoPanel from '../components/forest/ForestInfoPanel'
import ForestRegistrationModal from '../components/forest/ForestRegistrationModal'
import Header from '../components/layout/Header'
import Sidebar from '../components/layout/Sidebar'
import ForestMap from '../components/map/ForestMap'
import { useForestMap } from '../hooks/useForestMap'
import {
  useForestRegistration,
  validateForestName,
} from '../hooks/useForestRegistration'
import { usePolygonDrawing } from '../hooks/usePolygonDrawing'
import { normalizePolygonFeature } from '../utils/geoJsonUtils'
import { validatePolygonGeometry } from '../utils/geoUtils'

function savedRecordToViewPolygon(record) {
  if (!record?.id || !record.boundary?.geometry) return null
  return {
    drawId: record.id,
    id: record.id,
    status: 'Registered',
    createdAt: record.created_at,
    updatedAt: record.updated_at,
    metrics: {
      areaSqMeters: Number(record.area_hectares) * 10_000,
      areaHectares: Number(record.area_hectares),
      areaSqKm: Number(record.area_sq_km),
      vertexCount: Number(record.vertex_count),
      centroid: {
        lat: Number(record.centroid?.latitude),
        lng: Number(record.centroid?.longitude),
      },
    },
    feature: record.boundary,
  }
}

export default function ForestAreaPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isInfoPanelOpen, setIsInfoPanelOpen] = useState(false)

  const [selectedSavedId, setSelectedSavedId] = useState(null)
  const [editingSavedForest, setEditingSavedForest] = useState(null)
  const [editSaveError, setEditSaveError] = useState(null)
  const [updateSuccessMessage, setUpdateSuccessMessage] = useState(null)

  const infoPanelRef = useRef(null)
  const markPolygonRegisteredRef = useRef(null)
  const handledFocusKeyRef = useRef(null)
  const editingCallbacksRef = useRef({})
  const isSavingEditRef = useRef(false)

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

  const markPolygonRegisteredProxy = useCallback((oldDrawId) => {
    markPolygonRegisteredRef.current?.(oldDrawId)
  }, [])

  const handleRegistrationSuccess = useCallback((savedRecord) => {
    if (savedRecord?.id) {
      setSelectedSavedId(savedRecord.id)
      setEditingSavedForest(null)
      setEditSaveError(null)
    }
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
    updatingIds,
    updateRegisteredForest,
    lastSubmittedRecord,
    openModal: openRegistrationModal,
    closeModal,
    handleFieldChange,
    handleFieldBlur,
    submitRegistration: submitRegistrationInternal,
  } = useForestRegistration({
    markPolygonRegistered: markPolygonRegisteredProxy,
    onRegistrationSuccess: handleRegistrationSuccess,
  })

  const handleEditingSavedUpdatedProxy = useCallback(
    (forestId, feature, metrics) => {
      editingCallbacksRef.current.onEditingSavedUpdated?.(forestId, feature, metrics)
    },
    []
  )

  const handleDraftSelectedProxy = useCallback((drawId) => {
    editingCallbacksRef.current.onDraftSelected?.(drawId)
  }, [])

  const {
    drawMode,
    draftPolygons,
    selectedDraftPolygon,
    validationError,
    isDrawing,
    isEditing: isEditingDraft,
    prepareForStyleChange,
    restoreAfterStyleChange,
    startDrawing,
    startEditing: startEditingDraft,
    exitDrawingMode,
    toggleDrawingMode,
    deleteSelected,
    clearAll,
    clearSelection: clearDraftSelection,
    markPolygonRegistered,
    beginSavedForestEdit,
    endSavedForestEdit,
    dismissError: dismissDrawError,
  } = usePolygonDrawing({
    mapRef,
    isMapReady,
    onEditingSavedUpdated: handleEditingSavedUpdatedProxy,
    onDraftSelected: handleDraftSelectedProxy,
  })

  useEffect(() => {
    markPolygonRegisteredRef.current = markPolygonRegistered
  }, [markPolygonRegistered])

  useEffect(() => {
    editingCallbacksRef.current = {
      onEditingSavedUpdated: (forestId, feature, metrics) => {
        setEditingSavedForest((prev) => {
          if (!prev || prev.forestId !== forestId) return prev
          return {
            ...prev,
            feature,
            metrics,
          }
        })
        setEditSaveError(null)
      },
      onDraftSelected: () => {
        setSelectedSavedId(null)
        setUpdateSuccessMessage(null)
      },
    }
  }, [])

  useEffect(() => {
    if (!updateSuccessMessage) return undefined
    const timer = window.setTimeout(() => setUpdateSuccessMessage(null), 5000)
    return () => window.clearTimeout(timer)
  }, [updateSuccessMessage])

  // Derive active persisted record; clears cleanly if record was deleted externally
  const selectedRegisteredRecord = useMemo(
    () => registeredForests.find((item) => item.id === selectedSavedId) || null,
    [registeredForests, selectedSavedId]
  )

  const activeEditingDraft = useMemo(() => {
    if (!editingSavedForest || !selectedRegisteredRecord) return null
    if (editingSavedForest.forestId !== selectedRegisteredRecord.id) return null
    return editingSavedForest
  }, [editingSavedForest, selectedRegisteredRecord])

  const isEditingSaved = Boolean(activeEditingDraft)
  const isSavingEdit = Boolean(
    activeEditingDraft && updatingIds.has(activeEditingDraft.forestId)
  )

  const displayedPolygon = useMemo(() => {
    if (activeEditingDraft) {
      return {
        drawId: activeEditingDraft.forestId,
        id: activeEditingDraft.forestId,
        status: 'Editing boundary',
        createdAt: activeEditingDraft.originalRecord.created_at,
        updatedAt: activeEditingDraft.originalRecord.updated_at,
        metrics: activeEditingDraft.metrics,
        feature: activeEditingDraft.feature,
      }
    }
    if (selectedRegisteredRecord) {
      return savedRecordToViewPolygon(selectedRegisteredRecord)
    }
    return selectedDraftPolygon
  }, [activeEditingDraft, selectedDraftPolygon, selectedRegisteredRecord])

  const focusForestId = location.state?.focusForestId || null

  useEffect(() => {
    if (!focusForestId || !isMapReady) return undefined

    const focusKey = `${location.key}:${focusForestId}`
    if (handledFocusKeyRef.current === focusKey) return undefined

    const target = registeredForests.find((item) => item.id === focusForestId)
    if (!target) return undefined

    handledFocusKeyRef.current = focusKey

    const rafId = window.requestAnimationFrame(() => {
      endSavedForestEdit()
      clearDraftSelection()
      setEditingSavedForest(null)
      setEditSaveError(null)
      setUpdateSuccessMessage(null)
      setSelectedSavedId(target.id)
      if (target.boundary) {
        fitPolygonBounds(target.boundary)
      }
      navigate(location.pathname, { replace: true, state: null })
    })

    return () => window.cancelAnimationFrame(rafId)
  }, [
    clearDraftSelection,
    endSavedForestEdit,
    fitPolygonBounds,
    focusForestId,
    isMapReady,
    location.key,
    location.pathname,
    navigate,
    registeredForests,
  ])

  const handleSelectSavedPolygon = useCallback(
    (savedId) => {
      if (!savedId || activeEditingDraft) return
      clearDraftSelection()
      setSelectedSavedId(savedId)
      setUpdateSuccessMessage(null)
    },
    [activeEditingDraft, clearDraftSelection]
  )

  const handleEnterEditMode = useCallback(() => {
    if (!selectedRegisteredRecord) return

    const initialDraft = beginSavedForestEdit(selectedRegisteredRecord)
    if (!initialDraft) return

    setEditSaveError(null)
    setUpdateSuccessMessage(null)
    setEditingSavedForest({
      forestId: selectedRegisteredRecord.id,
      originalRecord: selectedRegisteredRecord,
      name: selectedRegisteredRecord.name || '',
      description: selectedRegisteredRecord.description || '',
      fieldErrors: { name: null },
      feature: initialDraft.feature,
      metrics: initialDraft.metrics,
    })
  }, [beginSavedForestEdit, selectedRegisteredRecord])

  const handleEditFieldChange = useCallback((field, value) => {
    setEditSaveError(null)
    setEditingSavedForest((prev) => {
      if (!prev) return prev
      const next = { ...prev, [field]: value }
      if (field === 'name') {
        next.fieldErrors = {
          ...prev.fieldErrors,
          name: validateForestName(value),
        }
      }
      return next
    })
  }, [])

  const handleCancelEdit = useCallback(() => {
    if (isSavingEditRef.current) return
    endSavedForestEdit(activeEditingDraft?.forestId)
    setEditingSavedForest(null)
    setEditSaveError(null)
  }, [activeEditingDraft?.forestId, endSavedForestEdit])

  const handleSaveEdit = useCallback(async () => {
    if (!activeEditingDraft || isSavingEditRef.current) return

    const nameError = validateForestName(activeEditingDraft.name)
    if (nameError) {
      setEditingSavedForest((prev) =>
        prev ? { ...prev, fieldErrors: { ...prev.fieldErrors, name: nameError } } : prev
      )
      setEditSaveError('Please fix the forest name error before saving changes.')
      return
    }

    const normalizedFeature = normalizePolygonFeature(activeEditingDraft.feature)
    const validation = validatePolygonGeometry(normalizedFeature)
    if (!validation.isValid) {
      setEditSaveError(validation.error)
      return
    }

    isSavingEditRef.current = true
    setEditSaveError(null)

    try {
      const updatedRecord = await updateRegisteredForest(
        activeEditingDraft.forestId,
        {
          name: activeEditingDraft.name.trim(),
          description: activeEditingDraft.description.trim() || null,
          boundary: normalizedFeature,
        }
      )

      endSavedForestEdit(activeEditingDraft.forestId)
      setEditingSavedForest(null)
      setSelectedSavedId(updatedRecord.id)
      setUpdateSuccessMessage(
        `Forest area "${updatedRecord.name}" updated successfully.`
      )
    } catch (err) {
      setEditSaveError(
        err?.response?.data?.detail ||
          err?.message ||
          'Unable to save updated forest boundary. Please try again.'
      )
    } finally {
      isSavingEditRef.current = false
    }
  }, [activeEditingDraft, endSavedForestEdit, updateRegisteredForest])

  const handleClearSelection = useCallback(() => {
    if (activeEditingDraft) return
    if (selectedSavedId) {
      setSelectedSavedId(null)
      setUpdateSuccessMessage(null)
      return
    }
    clearDraftSelection()
  }, [activeEditingDraft, clearDraftSelection, selectedSavedId])

  const openModal = useCallback(() => {
    if (!selectedDraftPolygon || selectedRegisteredRecord) return
    openRegistrationModal(selectedDraftPolygon)
  }, [openRegistrationModal, selectedDraftPolygon, selectedRegisteredRecord])

  const submitRegistration = useCallback(
    () => submitRegistrationInternal(selectedDraftPolygon),
    [selectedDraftPolygon, submitRegistrationInternal]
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

  const handleDismissError = useCallback(() => {
    dismissDrawError()
    dismissMapError()
  }, [dismissDrawError, dismissMapError])

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50 text-slate-900">
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          selectedPolygon={displayedPolygon}
          polygonCount={draftPolygons.length + registeredForests.length}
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
              isEditing={isEditingDraft}
              savedForests={registeredForests}
              selectedSavedId={selectedSavedId}
              editingSavedForest={activeEditingDraft}
              isSavingEdit={isSavingEdit}
              draftPolygons={draftPolygons}
              selectedPolygon={displayedPolygon}
              validationError={validationError}
              onSelectStyle={handleSelectStyle}
              onSelectSavedPolygon={handleSelectSavedPolygon}
              onStartDrawing={startDrawing}
              onStartEditing={startEditingDraft}
              onDeleteSelected={deleteSelected}
              onClearAll={clearAll}
              onExitDrawingMode={exitDrawingMode}
              onToggleDrawingMode={toggleDrawingMode}
              onSaveSavedEdit={handleSaveEdit}
              onCancelSavedEdit={handleCancelEdit}
              onZoomIn={zoomIn}
              onZoomOut={zoomOut}
              onResetNorth={resetNorth}
              onCurrentLocation={centerOnCurrentLocation}
              onResetView={resetView}
              onClearSelection={handleClearSelection}
              onDismissError={handleDismissError}
            />
          </div>

          <ForestInfoPanel
            panelRef={infoPanelRef}
            selectedPolygon={displayedPolygon}
            selectedRegisteredRecord={selectedRegisteredRecord}
            isEditingDraft={isEditingDraft}
            isEditingSaved={isEditingSaved}
            editingSavedForest={activeEditingDraft}
            editSaveError={editSaveError}
            isSavingEdit={isSavingEdit}
            updateSuccessMessage={updateSuccessMessage}
            isLoadingSaved={isLoadingSaved}
            loadError={loadError}
            isMobileOpen={isInfoPanelOpen}
            isMapReady={isMapReady}
            onCloseMobile={() => setIsInfoPanelOpen(false)}
            onStartDrawing={startDrawing}
            onOpenRegistration={openModal}
            onEnterEditMode={handleEnterEditMode}
            onEditFieldChange={handleEditFieldChange}
            onSaveEdit={handleSaveEdit}
            onCancelEdit={handleCancelEdit}
            onDismissUpdateSuccess={() => setUpdateSuccessMessage(null)}
          />
        </main>
      </div>

      <ForestRegistrationModal
        isOpen={isModalOpen}
        selectedPolygon={selectedDraftPolygon || (lastSubmittedRecord ? displayedPolygon : null)}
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

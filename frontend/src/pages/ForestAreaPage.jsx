import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import DeleteEditingPolygonModal from '../components/forest/DeleteEditingPolygonModal'
import ForestInfoPanel from '../components/forest/ForestInfoPanel'
import ForestRegistrationModal from '../components/forest/ForestRegistrationModal'
import Header from '../components/layout/Header'
import Sidebar from '../components/layout/Sidebar'
import ForestMap from '../components/map/ForestMap'
import { FOREST_EDIT_STATES } from '../constants/mapConfig'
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
  const [editState, setEditState] = useState(FOREST_EDIT_STATES.VIEW_MODE)
  const [editingSavedForest, setEditingSavedForest] = useState(null)
  const [isDeleteEditPolygonModalOpen, setIsDeleteEditPolygonModalOpen] =
    useState(false)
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
      setEditState(FOREST_EDIT_STATES.VIEW_MODE)
      setIsDeleteEditPolygonModalOpen(false)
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

  const handleReplacementCreatedProxy = useCallback(
    (forestId, feature, metrics) => {
      editingCallbacksRef.current.onReplacementCreated?.(forestId, feature, metrics)
    },
    []
  )

  const handleReplacementDrawInvalidProxy = useCallback((forestId, errorMsg) => {
    editingCallbacksRef.current.onReplacementDrawInvalid?.(forestId, errorMsg)
  }, [])

  const handleReplacementDrawExitedProxy = useCallback(() => {
    editingCallbacksRef.current.onReplacementDrawExited?.()
  }, [])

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
    removeSavedEditPolygon,
    startReplacementPolygonDraw,
    exitReplacementPolygonDraw,
    endSavedForestEdit,
    dismissError: dismissDrawError,
  } = usePolygonDrawing({
    mapRef,
    isMapReady,
    onEditingSavedUpdated: handleEditingSavedUpdatedProxy,
    onReplacementCreated: handleReplacementCreatedProxy,
    onReplacementDrawInvalid: handleReplacementDrawInvalidProxy,
    onReplacementDrawExited: handleReplacementDrawExitedProxy,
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
      onReplacementCreated: (forestId, feature, metrics) => {
        setEditingSavedForest((prev) => {
          if (!prev || prev.forestId !== forestId) return prev
          return {
            ...prev,
            feature,
            metrics,
            isReplacement: true,
          }
        })
        setEditState(FOREST_EDIT_STATES.EDITING_REPLACEMENT)
        setEditSaveError(null)
      },
      onReplacementDrawInvalid: (forestId, errorMsg) => {
        setEditingSavedForest((prev) => {
          if (!prev || prev.forestId !== forestId) return prev
          return {
            ...prev,
            feature: null,
            metrics: null,
          }
        })
        setEditState(FOREST_EDIT_STATES.POLYGON_REMOVED)
        setEditSaveError(errorMsg)
      },
      onReplacementDrawExited: () => {
        setEditState((prev) =>
          prev === FOREST_EDIT_STATES.DRAWING_REPLACEMENT
            ? FOREST_EDIT_STATES.POLYGON_REMOVED
            : prev
        )
      },
      onDraftSelected: () => {
        setSelectedSavedId(null)
        setEditingSavedForest(null)
        setEditState(FOREST_EDIT_STATES.VIEW_MODE)
        setUpdateSuccessMessage(null)
      },
    }
  }, [])

  useEffect(() => {
    if (!updateSuccessMessage) return undefined
    const timer = window.setTimeout(() => setUpdateSuccessMessage(null), 5000)
    return () => window.clearTimeout(timer)
  }, [updateSuccessMessage])

  const selectedRegisteredRecord = useMemo(
    () => registeredForests.find((item) => item.id === selectedSavedId) || null,
    [registeredForests, selectedSavedId]
  )

  const activeEditingDraft = useMemo(() => {
    if (!editingSavedForest || !selectedRegisteredRecord) return null
    if (editingSavedForest.forestId !== selectedRegisteredRecord.id) return null
    return editingSavedForest
  }, [editingSavedForest, selectedRegisteredRecord])

  const activeEditState = activeEditingDraft
    ? editState
    : FOREST_EDIT_STATES.VIEW_MODE

  const isEditingSaved = Boolean(activeEditingDraft)
  const isSavingEdit = Boolean(
    activeEditingDraft &&
      (editState === FOREST_EDIT_STATES.SAVING ||
        updatingIds.has(activeEditingDraft.forestId))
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
      setEditState(FOREST_EDIT_STATES.VIEW_MODE)
      setIsDeleteEditPolygonModalOpen(false)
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
      setEditState(FOREST_EDIT_STATES.VIEW_MODE)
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
    setIsDeleteEditPolygonModalOpen(false)
    setEditState(FOREST_EDIT_STATES.EDITING_EXISTING_POLYGON)
    setEditingSavedForest({
      forestId: selectedRegisteredRecord.id,
      originalRecord: selectedRegisteredRecord,
      name: selectedRegisteredRecord.name || '',
      description: selectedRegisteredRecord.description || '',
      fieldErrors: { name: null },
      feature: initialDraft.feature,
      metrics: initialDraft.metrics,
      isReplacement: false,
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

  const handleRequestDeleteEditPolygon = useCallback(() => {
    if (!activeEditingDraft?.feature || isSavingEditRef.current) return
    setIsDeleteEditPolygonModalOpen(true)
  }, [activeEditingDraft])

  const handleCancelDeleteEditPolygonModal = useCallback(() => {
    setIsDeleteEditPolygonModalOpen(false)
  }, [])

  const handleConfirmDeleteEditPolygon = useCallback(() => {
    if (!activeEditingDraft || isSavingEditRef.current) return

    removeSavedEditPolygon(activeEditingDraft.forestId)
    setIsDeleteEditPolygonModalOpen(false)
    setEditSaveError(null)
    setEditingSavedForest((prev) =>
      prev
        ? {
            ...prev,
            feature: null,
            metrics: null,
          }
        : prev
    )
    setEditState(FOREST_EDIT_STATES.POLYGON_REMOVED)
  }, [activeEditingDraft, removeSavedEditPolygon])

  const handleStartReplacementDraw = useCallback(() => {
    if (!activeEditingDraft || isSavingEditRef.current) return
    const started = startReplacementPolygonDraw(activeEditingDraft.forestId)
    if (started) {
      setEditSaveError(null)
      setEditState(FOREST_EDIT_STATES.DRAWING_REPLACEMENT)
    }
  }, [activeEditingDraft, startReplacementPolygonDraw])

  const handleExitReplacementDraw = useCallback(() => {
    if (!activeEditingDraft || isSavingEditRef.current) return
    exitReplacementPolygonDraw()
    setEditState(FOREST_EDIT_STATES.POLYGON_REMOVED)
  }, [activeEditingDraft, exitReplacementPolygonDraw])

  const handleCancelEdit = useCallback(() => {
    if (isSavingEditRef.current) return
    setEditState(FOREST_EDIT_STATES.CANCELLED)
    setIsDeleteEditPolygonModalOpen(false)
    endSavedForestEdit(activeEditingDraft?.forestId)
    setEditingSavedForest(null)
    setEditSaveError(null)
    setEditState(FOREST_EDIT_STATES.VIEW_MODE)
  }, [activeEditingDraft?.forestId, endSavedForestEdit])

  const handleSaveEdit = useCallback(async () => {
    if (!activeEditingDraft || isSavingEditRef.current) return

    if (
      !activeEditingDraft.feature ||
      editState === FOREST_EDIT_STATES.POLYGON_REMOVED ||
      editState === FOREST_EDIT_STATES.DRAWING_REPLACEMENT
    ) {
      setEditSaveError(
        'A valid replacement polygon boundary is required before saving changes.'
      )
      return
    }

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

    const fallbackEditState = activeEditingDraft.isReplacement
      ? FOREST_EDIT_STATES.EDITING_REPLACEMENT
      : FOREST_EDIT_STATES.EDITING_EXISTING_POLYGON

    isSavingEditRef.current = true
    setEditState(FOREST_EDIT_STATES.SAVING)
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

      setEditState(FOREST_EDIT_STATES.SAVE_SUCCESS)
      endSavedForestEdit(activeEditingDraft.forestId)
      setEditingSavedForest(null)
      setIsDeleteEditPolygonModalOpen(false)
      setSelectedSavedId(updatedRecord.id)
      setUpdateSuccessMessage(
        `Forest area "${updatedRecord.name}" updated successfully.`
      )
      setEditState(FOREST_EDIT_STATES.VIEW_MODE)
    } catch (err) {
      setEditState(fallbackEditState)
      setEditSaveError(
        err?.response?.data?.detail ||
        err?.message ||
        'Unable to save updated forest boundary. Please try again.'
      )
    } finally {
      isSavingEditRef.current = false
    }
  }, [activeEditingDraft, editState, endSavedForestEdit, updateRegisteredForest])

  const handleClearSelection = useCallback(() => {
    if (activeEditingDraft) return
    if (selectedSavedId) {
      setSelectedSavedId(null)
      setEditState(FOREST_EDIT_STATES.VIEW_MODE)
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
              editState={activeEditState}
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
              onRequestDeleteEditPolygon={handleRequestDeleteEditPolygon}
              onStartReplacementDraw={handleStartReplacementDraw}
              onExitReplacementDraw={handleExitReplacementDraw}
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
            editState={activeEditState}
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
            onStartReplacementDraw={handleStartReplacementDraw}
            onSaveEdit={handleSaveEdit}
            onCancelEdit={handleCancelEdit}
            onDismissUpdateSuccess={() => setUpdateSuccessMessage(null)}
          />
        </main>
      </div>

      <DeleteEditingPolygonModal
        isOpen={isDeleteEditPolygonModalOpen}
        forestName={
          activeEditingDraft?.name || activeEditingDraft?.originalRecord?.name
        }
        onConfirm={handleConfirmDeleteEditPolygon}
        onCancel={handleCancelDeleteEditPolygonModal}
      />

      <ForestRegistrationModal
        isOpen={isModalOpen}
        selectedPolygon={
          selectedDraftPolygon || (lastSubmittedRecord ? displayedPolygon : null)
        }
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

import MapboxDraw from '@mapbox/mapbox-gl-draw'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DRAW_MODES, FOREST_DRAW_STYLES } from '../constants/mapConfig'
import {
  buildForestGeoJsonFeature,
  generateTemporaryPolygonId,
  normalizePolygonFeature,
} from '../utils/geoJsonUtils'
import {
  calculatePolygonMetrics,
  validatePolygonGeometry,
} from '../utils/geoUtils'

function configureDrawClassesForMapLibre() {
  MapboxDraw.constants.classes.CANVAS = 'maplibregl-canvas'
  MapboxDraw.constants.classes.CONTROL_BASE = 'maplibregl-ctrl'
  MapboxDraw.constants.classes.CONTROL_PREFIX = 'maplibregl-ctrl-'
  MapboxDraw.constants.classes.CONTROL_GROUP = 'maplibregl-ctrl-group'
  MapboxDraw.constants.classes.ATTRIBUTION = 'maplibregl-ctrl-attrib'
}

export function usePolygonDrawing({
  mapRef,
  isMapReady,
  onEditingSavedUpdated,
  onDraftSelected,
}) {
  const drawRef = useRef(null)
  const metadataMapRef = useRef(new Map())
  const lastValidFeatureMapRef = useRef(new Map())
  const styleSnapshotRef = useRef(null)
  const editingSavedIdRef = useRef(null)
  const savedFeatureSnapshotRef = useRef(null)

  const onEditingSavedUpdatedRef = useRef(onEditingSavedUpdated)
  const onDraftSelectedRef = useRef(onDraftSelected)

  useEffect(() => {
    onEditingSavedUpdatedRef.current = onEditingSavedUpdated
    onDraftSelectedRef.current = onDraftSelected
  }, [onDraftSelected, onEditingSavedUpdated])

  const [drawMode, setDrawMode] = useState(DRAW_MODES.SIMPLE_SELECT)
  const [draftPolygons, setDraftPolygons] = useState([])
  const [selectedDrawId, setSelectedDrawId] = useState(null)
  const [validationError, setValidationError] = useState(null)

  const upsertPolygonRecord = useCallback((rawFeature, statusOverride) => {
    const drawId = rawFeature.id
    const now = new Date().toISOString()
    const existingMeta = metadataMapRef.current.get(drawId)

    const normalizedFeature = normalizePolygonFeature(rawFeature)

    const metadata = existingMeta
      ? {
          ...existingMeta,
          status: statusOverride || existingMeta.status,
          updatedAt: now,
        }
      : {
          id: generateTemporaryPolygonId(),
          status: statusOverride || 'Draft boundary',
          createdAt: now,
          updatedAt: now,
        }

    metadataMapRef.current.set(drawId, metadata)
    lastValidFeatureMapRef.current.set(drawId, structuredClone(normalizedFeature))

    const metrics = calculatePolygonMetrics(normalizedFeature)
    const geoJsonFeature = buildForestGeoJsonFeature(normalizedFeature, metadata, metrics)

    const record = {
      drawId,
      id: metadata.id,
      status: metadata.status,
      createdAt: metadata.createdAt,
      updatedAt: metadata.updatedAt,
      metrics,
      feature: geoJsonFeature,
    }

    setDraftPolygons((prev) => {
      const index = prev.findIndex((item) => item.drawId === drawId)
      if (index === -1) {
        return [...prev, record]
      }
      const next = [...prev]
      next[index] = record
      return next
    })

    return record
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !isMapReady || drawRef.current) {
      return undefined
    }

    const metadataMap = metadataMapRef.current
    const lastValidFeatureMap = lastValidFeatureMapRef.current

    configureDrawClassesForMapLibre()

    const draw = new MapboxDraw({
      displayControlsDefault: false,
      defaultMode: DRAW_MODES.SIMPLE_SELECT,
      styles: FOREST_DRAW_STYLES,
    })

    drawRef.current = draw
    map.addControl(draw)

    const handleCreate = (event) => {
      const createdFeatures = event?.features || []
      for (const rawFeature of createdFeatures) {
        if (editingSavedIdRef.current) {
          draw.delete(rawFeature.id)
          continue
        }

        const normalized = normalizePolygonFeature(rawFeature)
        const validation = validatePolygonGeometry(normalized)
        if (!validation.isValid) {
          draw.delete(rawFeature.id)
          setValidationError(validation.error)
          continue
        }

        draw.add(normalized)
        setValidationError(null)
        upsertPolygonRecord(normalized, 'Draft boundary')
        setSelectedDrawId(rawFeature.id)
        onDraftSelectedRef.current?.(rawFeature.id)
      }
    }

    const handleUpdate = (event) => {
      const updatedFeatures = event?.features || []
      for (const rawFeature of updatedFeatures) {
        const normalized = normalizePolygonFeature(rawFeature)
        const validation = validatePolygonGeometry(normalized)

        if (rawFeature.id === editingSavedIdRef.current) {
          if (!validation.isValid) {
            setValidationError(validation.error)
            const previousValid = lastValidFeatureMapRef.current.get(rawFeature.id)
            if (previousValid) {
              draw.add(previousValid)
            }
            continue
          }

          draw.add(normalized)
          setValidationError(null)
          lastValidFeatureMapRef.current.set(rawFeature.id, structuredClone(normalized))

          const meta = metadataMapRef.current.get(rawFeature.id) || {
            id: rawFeature.id,
            status: 'Editing boundary',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }
          const metrics = calculatePolygonMetrics(normalized)
          const updatedFeature = buildForestGeoJsonFeature(normalized, meta, metrics)
          onEditingSavedUpdatedRef.current?.(rawFeature.id, updatedFeature, metrics)
          continue
        }

        if (!validation.isValid) {
          setValidationError(validation.error)
          const previousValid = lastValidFeatureMapRef.current.get(rawFeature.id)
          if (previousValid) {
            draw.add(previousValid)
          }
          continue
        }

        draw.add(normalized)
        setValidationError(null)
        upsertPolygonRecord(normalized, 'Draft boundary')
      }
    }

    const handleDelete = (event) => {
      const deletedIds = new Set((event?.features || []).map((f) => f.id))
      if (deletedIds.size === 0) return

      // Prevent accidental whole-polygon deletion while editing a saved forest via keyboard Delete
      if (editingSavedIdRef.current && deletedIds.has(editingSavedIdRef.current)) {
        const savedId = editingSavedIdRef.current
        const fallbackFeature =
          lastValidFeatureMapRef.current.get(savedId) || savedFeatureSnapshotRef.current
        if (fallbackFeature) {
          draw.add(fallbackFeature)
          draw.changeMode(DRAW_MODES.DIRECT_SELECT, { featureId: savedId })
          setDrawMode(DRAW_MODES.DIRECT_SELECT)
          setValidationError(
            'A forest polygon requires at least 3 distinct vertices. Use Cancel Editing to discard changes.'
          )
        }
        return
      }

      for (const id of deletedIds) {
        metadataMapRef.current.delete(id)
        lastValidFeatureMapRef.current.delete(id)
      }

      setDraftPolygons((prev) => prev.filter((item) => !deletedIds.has(item.drawId)))
      setSelectedDrawId((prevSelected) =>
        prevSelected && deletedIds.has(prevSelected) ? null : prevSelected
      )
    }

    const handleSelectionChange = (event) => {
      if (editingSavedIdRef.current) return
      const selectedFeatures = event?.features || []
      const nextSelectedId = selectedFeatures[0]?.id ?? null
      setSelectedDrawId(nextSelectedId)
      if (nextSelectedId) {
        onDraftSelectedRef.current?.(nextSelectedId)
      }
    }

    const handleModeChange = (event) => {
      const nextMode = event?.mode
      if (!nextMode) return

      // Keep saved-forest Edit Mode locked onto direct_select of the target polygon
      if (editingSavedIdRef.current && nextMode !== DRAW_MODES.DIRECT_SELECT) {
        const activeSavedId = editingSavedIdRef.current
        window.requestAnimationFrame(() => {
          if (
            drawRef.current &&
            editingSavedIdRef.current === activeSavedId &&
            drawRef.current.get(activeSavedId)
          ) {
            drawRef.current.changeMode(DRAW_MODES.DIRECT_SELECT, {
              featureId: activeSavedId,
            })
            setDrawMode(DRAW_MODES.DIRECT_SELECT)
          }
        })
        return
      }

      setDrawMode(nextMode)
    }

    map.on('draw.create', handleCreate)
    map.on('draw.update', handleUpdate)
    map.on('draw.delete', handleDelete)
    map.on('draw.selectionchange', handleSelectionChange)
    map.on('draw.modechange', handleModeChange)

    return () => {
      map.off('draw.create', handleCreate)
      map.off('draw.update', handleUpdate)
      map.off('draw.delete', handleDelete)
      map.off('draw.selectionchange', handleSelectionChange)
      map.off('draw.modechange', handleModeChange)

      if (map.hasControl(draw)) {
        map.removeControl(draw)
      }
      drawRef.current = null
      editingSavedIdRef.current = null
      savedFeatureSnapshotRef.current = null
      metadataMap.clear()
      lastValidFeatureMap.clear()
    }
  }, [isMapReady, mapRef, upsertPolygonRecord])

  const prepareForStyleChange = useCallback(() => {
    const map = mapRef.current
    const draw = drawRef.current
    if (!map || !draw) return

    styleSnapshotRef.current = {
      featureCollection: draw.getAll(),
      mode: draw.getMode(),
      selectedIds: draw.getSelectedIds(),
      editingSavedId: editingSavedIdRef.current,
    }

    if (map.hasControl(draw)) {
      map.removeControl(draw)
    }
  }, [mapRef])

  const restoreAfterStyleChange = useCallback(() => {
    const map = mapRef.current
    const draw = drawRef.current
    const snapshot = styleSnapshotRef.current
    if (!map || !draw) return

    if (!map.hasControl(draw)) {
      map.addControl(draw)
    }

    if (snapshot?.featureCollection?.features?.length) {
      const validFeatures = snapshot.featureCollection.features.filter(
        (f) => f?.geometry?.type === 'Polygon' && f.geometry.coordinates?.[0]?.length >= 4
      )
      if (validFeatures.length > 0) {
        draw.set({
          type: 'FeatureCollection',
          features: validFeatures,
        })
      }
    }

    if (snapshot?.editingSavedId) {
      draw.changeMode(DRAW_MODES.DIRECT_SELECT, {
        featureId: snapshot.editingSavedId,
      })
      setDrawMode(DRAW_MODES.DIRECT_SELECT)
    } else if (snapshot?.mode === DRAW_MODES.DIRECT_SELECT && snapshot.selectedIds?.[0]) {
      draw.changeMode(DRAW_MODES.DIRECT_SELECT, {
        featureId: snapshot.selectedIds[0],
      })
      setDrawMode(DRAW_MODES.DIRECT_SELECT)
    } else if (snapshot?.mode === DRAW_MODES.DRAW_POLYGON) {
      draw.changeMode(DRAW_MODES.DRAW_POLYGON)
      setDrawMode(DRAW_MODES.DRAW_POLYGON)
    } else if (snapshot?.selectedIds?.length) {
      draw.changeMode(DRAW_MODES.SIMPLE_SELECT, {
        featureIds: snapshot.selectedIds,
      })
      setDrawMode(DRAW_MODES.SIMPLE_SELECT)
    } else {
      draw.changeMode(DRAW_MODES.SIMPLE_SELECT)
      setDrawMode(DRAW_MODES.SIMPLE_SELECT)
    }

    styleSnapshotRef.current = null
  }, [mapRef])

  const startDrawing = useCallback(() => {
    const draw = drawRef.current
    if (!draw || editingSavedIdRef.current) return
    setValidationError(null)
    draw.changeMode(DRAW_MODES.DRAW_POLYGON)
    setDrawMode(DRAW_MODES.DRAW_POLYGON)
  }, [])

  const startEditing = useCallback(() => {
    const draw = drawRef.current
    if (!draw || editingSavedIdRef.current) return

    const targetId = selectedDrawId || draftPolygons[0]?.drawId
    if (!targetId) {
      setValidationError('Draw a forest polygon first before editing vertices.')
      return
    }

    setValidationError(null)
    setSelectedDrawId(targetId)
    draw.changeMode(DRAW_MODES.DIRECT_SELECT, { featureId: targetId })
    setDrawMode(DRAW_MODES.DIRECT_SELECT)
  }, [draftPolygons, selectedDrawId])

  const exitDrawingMode = useCallback(() => {
    const draw = drawRef.current
    if (!draw || editingSavedIdRef.current) return

    if (selectedDrawId && drawMode === DRAW_MODES.DIRECT_SELECT) {
      draw.changeMode(DRAW_MODES.SIMPLE_SELECT, { featureIds: [selectedDrawId] })
    } else {
      draw.changeMode(DRAW_MODES.SIMPLE_SELECT)
    }
    setDrawMode(DRAW_MODES.SIMPLE_SELECT)
  }, [drawMode, selectedDrawId])

  const toggleDrawingMode = useCallback(() => {
    if (editingSavedIdRef.current) return
    if (drawMode === DRAW_MODES.DRAW_POLYGON) {
      exitDrawingMode()
    } else {
      startDrawing()
    }
  }, [drawMode, exitDrawingMode, startDrawing])

  const deleteSelected = useCallback(() => {
    const draw = drawRef.current
    if (!draw || !selectedDrawId || editingSavedIdRef.current) return

    const deletedId = selectedDrawId
    draw.delete(deletedId)
    metadataMapRef.current.delete(deletedId)
    lastValidFeatureMapRef.current.delete(deletedId)

    setDraftPolygons((prev) => prev.filter((item) => item.drawId !== deletedId))
    setSelectedDrawId(null)
    setValidationError(null)
    draw.changeMode(DRAW_MODES.SIMPLE_SELECT)
    setDrawMode(DRAW_MODES.SIMPLE_SELECT)
  }, [selectedDrawId])

  const clearAll = useCallback(() => {
    const draw = drawRef.current
    if (!draw || editingSavedIdRef.current) return

    draw.deleteAll()
    metadataMapRef.current.clear()
    lastValidFeatureMapRef.current.clear()

    setDraftPolygons([])
    setSelectedDrawId(null)
    setValidationError(null)
    draw.changeMode(DRAW_MODES.SIMPLE_SELECT)
    setDrawMode(DRAW_MODES.SIMPLE_SELECT)
  }, [])

  const clearSelection = useCallback(() => {
    const draw = drawRef.current
    if (!draw || editingSavedIdRef.current) return

    draw.changeMode(DRAW_MODES.SIMPLE_SELECT, { featureIds: [] })
    setSelectedDrawId(null)
    setDrawMode(DRAW_MODES.SIMPLE_SELECT)
  }, [])

  const markPolygonRegistered = useCallback((oldDrawId) => {
    if (!oldDrawId) return

    const draw = drawRef.current
    metadataMapRef.current.delete(oldDrawId)
    lastValidFeatureMapRef.current.delete(oldDrawId)

    if (draw) {
      draw.delete(oldDrawId)
      draw.changeMode(DRAW_MODES.SIMPLE_SELECT)
    }

    setDrawMode(DRAW_MODES.SIMPLE_SELECT)
    setSelectedDrawId(null)
    setDraftPolygons((prev) => prev.filter((item) => item.drawId !== oldDrawId))
  }, [])

  const beginSavedForestEdit = useCallback((savedRecord) => {
    const draw = drawRef.current
    if (!draw || !savedRecord?.id || !savedRecord.boundary?.geometry) {
      return null
    }

    const forestId = savedRecord.id
    const normalizedFeature = normalizePolygonFeature({
      type: 'Feature',
      id: forestId,
      properties: {},
      geometry: structuredClone(savedRecord.boundary.geometry),
    })

    editingSavedIdRef.current = forestId
    savedFeatureSnapshotRef.current = structuredClone(normalizedFeature)

    metadataMapRef.current.set(forestId, {
      id: forestId,
      status: 'Editing boundary',
      createdAt: savedRecord.created_at,
      updatedAt: savedRecord.updated_at,
    })
    lastValidFeatureMapRef.current.set(forestId, structuredClone(normalizedFeature))

    setSelectedDrawId(null)
    setValidationError(null)

    draw.delete(forestId)
    draw.add(normalizedFeature)
    draw.changeMode(DRAW_MODES.DIRECT_SELECT, { featureId: forestId })
    setDrawMode(DRAW_MODES.DIRECT_SELECT)

    const metrics = calculatePolygonMetrics(normalizedFeature)
    const initialGeoJson = buildForestGeoJsonFeature(
      normalizedFeature,
      {
        id: forestId,
        status: 'Editing boundary',
        createdAt: savedRecord.created_at,
        updatedAt: savedRecord.updated_at,
      },
      metrics
    )

    return {
      feature: initialGeoJson,
      metrics,
    }
  }, [])

  const endSavedForestEdit = useCallback((targetForestId) => {
    const draw = drawRef.current
    const activeId = targetForestId || editingSavedIdRef.current
    editingSavedIdRef.current = null
    savedFeatureSnapshotRef.current = null

    if (activeId) {
      metadataMapRef.current.delete(activeId)
      lastValidFeatureMapRef.current.delete(activeId)
      if (draw) {
        draw.delete(activeId)
      }
    }

    if (draw) {
      draw.changeMode(DRAW_MODES.SIMPLE_SELECT)
    }
    setDrawMode(DRAW_MODES.SIMPLE_SELECT)
    setValidationError(null)
  }, [])

  const dismissError = useCallback(() => {
    setValidationError(null)
  }, [])

  const selectedDraftPolygon = useMemo(
    () => draftPolygons.find((item) => item.drawId === selectedDrawId) || null,
    [draftPolygons, selectedDrawId]
  )

  return {
    drawMode,
    draftPolygons,
    selectedDraftPolygon,
    selectedDrawId,
    validationError,
    isDrawing: drawMode === DRAW_MODES.DRAW_POLYGON,
    isEditing: drawMode === DRAW_MODES.DIRECT_SELECT,
    prepareForStyleChange,
    restoreAfterStyleChange,
    startDrawing,
    startEditing,
    exitDrawingMode,
    toggleDrawingMode,
    deleteSelected,
    clearAll,
    clearSelection,
    markPolygonRegistered,
    beginSavedForestEdit,
    endSavedForestEdit,
    dismissError,
  }
}

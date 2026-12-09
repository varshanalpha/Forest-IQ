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
  onPolygonUpdated,
  onPolygonsDeleted,
  onPolygonsCleared,
}) {
  const drawRef = useRef(null)
  const metadataMapRef = useRef(new Map())
  const lastValidFeatureMapRef = useRef(new Map())
  const styleSnapshotRef = useRef(null)

  const onPolygonUpdatedRef = useRef(onPolygonUpdated)
  const onPolygonsDeletedRef = useRef(onPolygonsDeleted)
  const onPolygonsClearedRef = useRef(onPolygonsCleared)

  useEffect(() => {
    onPolygonUpdatedRef.current = onPolygonUpdated
    onPolygonsDeletedRef.current = onPolygonsDeleted
    onPolygonsClearedRef.current = onPolygonsCleared
  }, [onPolygonUpdated, onPolygonsDeleted, onPolygonsCleared])

  const [drawMode, setDrawMode] = useState(DRAW_MODES.SIMPLE_SELECT)
  const [polygons, setPolygons] = useState([])
  const [selectedDrawId, setSelectedDrawId] = useState(null)
  const [validationError, setValidationError] = useState(null)

  const upsertPolygonRecord = useCallback((rawFeature, statusOverride) => {
    const drawId = rawFeature.id
    const now = new Date().toISOString()
    const existingMeta = metadataMapRef.current.get(drawId)

    // Normalize coordinates first so metrics, map state, and exported GeoJSON match identically.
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

    setPolygons((prev) => {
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
        const normalized = normalizePolygonFeature(rawFeature)
        const validation = validatePolygonGeometry(normalized)
        if (!validation.isValid) {
          draw.delete(rawFeature.id)
          setValidationError(validation.error)
          continue
        }

        // Sync normalized coordinates back into MapboxDraw so map geometry matches state exactly
        draw.add(normalized)
        setValidationError(null)
        upsertPolygonRecord(normalized, 'Draft boundary')
        setSelectedDrawId(rawFeature.id)
      }
    }

    const handleUpdate = (event) => {
      const updatedFeatures = event?.features || []
      for (const rawFeature of updatedFeatures) {
        const normalized = normalizePolygonFeature(rawFeature)
        const validation = validatePolygonGeometry(normalized)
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

        // Editing a registered polygon invalidates registration and transitions it back to Draft
        const existingMeta = metadataMapRef.current.get(rawFeature.id)
        const wasRegistered = existingMeta?.status === 'Registered'
        const updatedRecord = upsertPolygonRecord(
          normalized,
          wasRegistered ? 'Draft boundary' : undefined
        )
        if (wasRegistered) {
          onPolygonUpdatedRef.current?.(rawFeature.id, updatedRecord)
        }
      }
    }

    const handleDelete = (event) => {
      const deletedIds = new Set((event?.features || []).map((f) => f.id))
      if (deletedIds.size === 0) return

      for (const id of deletedIds) {
        metadataMapRef.current.delete(id)
        lastValidFeatureMapRef.current.delete(id)
      }

      setPolygons((prev) => prev.filter((item) => !deletedIds.has(item.drawId)))
      setSelectedDrawId((prevSelected) =>
        prevSelected && deletedIds.has(prevSelected) ? null : prevSelected
      )
      onPolygonsDeletedRef.current?.(deletedIds)
    }

    const handleSelectionChange = (event) => {
      const selectedFeatures = event?.features || []
      const nextSelectedId = selectedFeatures[0]?.id ?? null
      setSelectedDrawId(nextSelectedId)
    }

    const handleModeChange = (event) => {
      if (event?.mode) {
        setDrawMode(event.mode)
      }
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

    if (snapshot?.mode === DRAW_MODES.DIRECT_SELECT && snapshot.selectedIds?.[0]) {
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
    if (!draw) return
    setValidationError(null)
    draw.changeMode(DRAW_MODES.DRAW_POLYGON)
    setDrawMode(DRAW_MODES.DRAW_POLYGON)
  }, [])

  const startEditing = useCallback(() => {
    const draw = drawRef.current
    if (!draw) return

    const targetId = selectedDrawId || polygons[0]?.drawId
    if (!targetId) {
      setValidationError('Draw a forest polygon first before editing vertices.')
      return
    }

    setValidationError(null)
    setSelectedDrawId(targetId)
    draw.changeMode(DRAW_MODES.DIRECT_SELECT, { featureId: targetId })
    setDrawMode(DRAW_MODES.DIRECT_SELECT)
  }, [polygons, selectedDrawId])

  const exitDrawingMode = useCallback(() => {
    const draw = drawRef.current
    if (!draw) return

    if (selectedDrawId && drawMode === DRAW_MODES.DIRECT_SELECT) {
      draw.changeMode(DRAW_MODES.SIMPLE_SELECT, { featureIds: [selectedDrawId] })
    } else {
      draw.changeMode(DRAW_MODES.SIMPLE_SELECT)
    }
    setDrawMode(DRAW_MODES.SIMPLE_SELECT)
  }, [drawMode, selectedDrawId])

  const toggleDrawingMode = useCallback(() => {
    if (drawMode === DRAW_MODES.DRAW_POLYGON) {
      exitDrawingMode()
    } else {
      startDrawing()
    }
  }, [drawMode, exitDrawingMode, startDrawing])

  const deleteSelected = useCallback(() => {
    const draw = drawRef.current
    if (!draw || !selectedDrawId) return

    const deletedId = selectedDrawId
    draw.delete(deletedId)
    metadataMapRef.current.delete(deletedId)
    lastValidFeatureMapRef.current.delete(deletedId)

    setPolygons((prev) => prev.filter((item) => item.drawId !== deletedId))
    setSelectedDrawId(null)
    setValidationError(null)
    draw.changeMode(DRAW_MODES.SIMPLE_SELECT)
    setDrawMode(DRAW_MODES.SIMPLE_SELECT)
    onPolygonsDeletedRef.current?.(new Set([deletedId]))
  }, [selectedDrawId])

  const clearAll = useCallback(() => {
    const draw = drawRef.current
    if (!draw) return

    draw.deleteAll()
    metadataMapRef.current.clear()
    lastValidFeatureMapRef.current.clear()

    setPolygons([])
    setSelectedDrawId(null)
    setValidationError(null)
    draw.changeMode(DRAW_MODES.SIMPLE_SELECT)
    setDrawMode(DRAW_MODES.SIMPLE_SELECT)
    onPolygonsClearedRef.current?.()
  }, [])

  const clearSelection = useCallback(() => {
    const draw = drawRef.current
    if (!draw) return

    draw.changeMode(DRAW_MODES.SIMPLE_SELECT, { featureIds: [] })
    setSelectedDrawId(null)
    setDrawMode(DRAW_MODES.SIMPLE_SELECT)
  }, [])

  const selectPolygon = useCallback((drawId) => {
    const draw = drawRef.current
    if (!draw || !drawId) return

    setValidationError(null)
    setSelectedDrawId(drawId)
    draw.changeMode(DRAW_MODES.SIMPLE_SELECT, { featureIds: [drawId] })
    setDrawMode(DRAW_MODES.SIMPLE_SELECT)
  }, [])

  const markPolygonRegistered = useCallback((drawId, registeredRecord) => {
    if (!drawId) return

    const existingMeta = metadataMapRef.current.get(drawId)
    const now = registeredRecord?.created_at || new Date().toISOString()

    if (existingMeta) {
      metadataMapRef.current.set(drawId, {
        ...existingMeta,
        status: 'Registered',
        updatedAt: now,
      })
    }

    setPolygons((prev) =>
      prev.map((item) => {
        if (item.drawId !== drawId) return item
        return {
          ...item,
          status: 'Registered',
          updatedAt: now,
          feature: {
            ...item.feature,
            properties: {
              ...item.feature.properties,
              status: 'registered',
              forest_id: registeredRecord?.id ?? item.feature.properties.forest_id,
              forest_name: registeredRecord?.name ?? item.feature.properties.forest_name,
            },
          },
        }
      })
    )
  }, [])

  const dismissError = useCallback(() => {
    setValidationError(null)
  }, [])

  const selectedPolygon = useMemo(
    () => polygons.find((item) => item.drawId === selectedDrawId) || null,
    [polygons, selectedDrawId]
  )

  return {
    drawMode,
    polygons,
    selectedPolygon,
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
    selectPolygon,
    markPolygonRegistered,
    dismissError,
  }
}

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

function recordFromSavedApiResponse(savedRecord) {
  const geometry = savedRecord.boundary?.geometry
  const feature = {
    type: 'Feature',
    id: savedRecord.id,
    properties: savedRecord.boundary?.properties || {
      forest_id: savedRecord.id,
      name: savedRecord.name,
      description: savedRecord.description,
      status: savedRecord.status,
      area_hectares: savedRecord.area_hectares,
      area_sq_km: savedRecord.area_sq_km,
      vertex_count: savedRecord.vertex_count,
      centroid: [
        savedRecord.centroid.longitude,
        savedRecord.centroid.latitude,
      ],
      created_at: savedRecord.created_at,
      updated_at: savedRecord.updated_at,
    },
    geometry,
  }

  return {
    drawId: savedRecord.id,
    id: savedRecord.id,
    status: 'Registered',
    createdAt: savedRecord.created_at,
    updatedAt: savedRecord.updated_at,
    metrics: {
      areaSqMeters: Number(savedRecord.area_hectares) * 10_000,
      areaHectares: Number(savedRecord.area_hectares),
      areaSqKm: Number(savedRecord.area_sq_km),
      vertexCount: Number(savedRecord.vertex_count),
      centroid: {
        lat: Number(savedRecord.centroid.latitude),
        lng: Number(savedRecord.centroid.longitude),
      },
    },
    feature,
  }
}

export function usePolygonDrawing({
  mapRef,
  isMapReady,
  savedRecords = [],
  onPolygonUpdated,
  onPolygonsDeleted,
  onPolygonsCleared,
}) {
  const drawRef = useRef(null)
  const metadataMapRef = useRef(new Map())
  const lastValidFeatureMapRef = useRef(new Map())
  const styleSnapshotRef = useRef(null)
  const hydratedIdsRef = useRef(new Set())

  const onPolygonUpdatedRef = useRef(onPolygonUpdated)
  const onPolygonsDeletedRef = useRef(onPolygonsDeleted)
  const onPolygonsClearedRef = useRef(onPolygonsCleared)

  useEffect(() => {
    onPolygonUpdatedRef.current = onPolygonUpdated
    onPolygonsDeletedRef.current = onPolygonsDeleted
    onPolygonsClearedRef.current = onPolygonsCleared
  }, [onPolygonUpdated, onPolygonsDeleted, onPolygonsCleared])

  const [drawMode, setDrawMode] = useState(DRAW_MODES.SIMPLE_SELECT)
  const [localPolygons, setLocalPolygons] = useState([])
  const [dismissedSavedIds, setDismissedSavedIds] = useState(() => new Set())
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

    setLocalPolygons((prev) => {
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
    const hydratedIds = hydratedIdsRef.current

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
        hydratedIdsRef.current.delete(id)
      }

      setLocalPolygons((prev) => prev.filter((item) => !deletedIds.has(item.drawId)))
      setDismissedSavedIds((prev) => {
        const next = new Set(prev)
        for (const id of deletedIds) next.add(id)
        return next
      })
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
      hydratedIds.clear()
    }
  }, [isMapReady, mapRef, upsertPolygonRecord])

  // Sync persisted forest polygons from GET /api/forest-areas into MapboxDraw once ready
  useEffect(() => {
    const draw = drawRef.current
    if (!isMapReady || !draw || !Array.isArray(savedRecords)) {
      return
    }

    const activeSavedIds = new Set(
      savedRecords.map((item) => item?.id).filter(Boolean)
    )
    const deletedHydratedIds = []

    for (const existingId of hydratedIdsRef.current) {
      const meta = metadataMapRef.current.get(existingId)
      if (!activeSavedIds.has(existingId) && meta?.status === 'Registered') {
        draw.delete(existingId)
        metadataMapRef.current.delete(existingId)
        lastValidFeatureMapRef.current.delete(existingId)
        hydratedIdsRef.current.delete(existingId)
        deletedHydratedIds.push(existingId)
      }
    }

    let rafId = null
    if (deletedHydratedIds.length > 0) {
      rafId = window.requestAnimationFrame(() => {
        setSelectedDrawId((prev) =>
          prev && deletedHydratedIds.includes(prev) ? null : prev
        )
      })
    }

    for (const saved of savedRecords) {
      if (
        !saved?.id ||
        hydratedIdsRef.current.has(saved.id) ||
        dismissedSavedIds.has(saved.id)
      ) {
        continue
      }
      if (!saved.boundary?.geometry || saved.boundary.geometry.type !== 'Polygon') {
        continue
      }

      hydratedIdsRef.current.add(saved.id)

      metadataMapRef.current.set(saved.id, {
        id: saved.id,
        status: 'Registered',
        createdAt: saved.created_at,
        updatedAt: saved.updated_at,
      })

      lastValidFeatureMapRef.current.set(saved.id, {
        type: 'Feature',
        id: saved.id,
        properties: {},
        geometry: structuredClone(saved.boundary.geometry),
      })

      draw.add({
        type: 'Feature',
        id: saved.id,
        properties: {},
        geometry: structuredClone(saved.boundary.geometry),
      })
    }

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
      }
    }
  }, [dismissedSavedIds, isMapReady, savedRecords])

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

  const polygons = useMemo(() => {
    const localIds = new Set(localPolygons.map((item) => item.drawId))
    const savedItems = (savedRecords || [])
      .filter(
        (saved) =>
          saved?.id &&
          !localIds.has(saved.id) &&
          !dismissedSavedIds.has(saved.id) &&
          saved.boundary?.geometry?.type === 'Polygon'
      )
      .map(recordFromSavedApiResponse)

    return [...localPolygons, ...savedItems]
  }, [dismissedSavedIds, localPolygons, savedRecords])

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
    hydratedIdsRef.current.delete(deletedId)

    setLocalPolygons((prev) => prev.filter((item) => item.drawId !== deletedId))
    setDismissedSavedIds((prev) => {
      const next = new Set(prev)
      next.add(deletedId)
      return next
    })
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
    hydratedIdsRef.current.clear()

    setLocalPolygons([])
    setDismissedSavedIds(
      new Set((savedRecords || []).map((item) => item?.id).filter(Boolean))
    )
    setSelectedDrawId(null)
    setValidationError(null)
    draw.changeMode(DRAW_MODES.SIMPLE_SELECT)
    setDrawMode(DRAW_MODES.SIMPLE_SELECT)
    onPolygonsClearedRef.current?.()
  }, [savedRecords])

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

  const markPolygonRegistered = useCallback((oldDrawId, savedRecord) => {
    if (!oldDrawId || !savedRecord?.id) return

    const draw = drawRef.current
    const newId = savedRecord.id
    const persistedRecord = recordFromSavedApiResponse(savedRecord)

    hydratedIdsRef.current.add(newId)
    metadataMapRef.current.delete(oldDrawId)
    metadataMapRef.current.set(newId, {
      id: newId,
      status: 'Registered',
      createdAt: savedRecord.created_at,
      updatedAt: savedRecord.updated_at,
    })

    lastValidFeatureMapRef.current.delete(oldDrawId)
    lastValidFeatureMapRef.current.set(newId, {
      type: 'Feature',
      id: newId,
      properties: {},
      geometry: structuredClone(savedRecord.boundary.geometry),
    })

    if (draw) {
      draw.delete(oldDrawId)
      draw.add({
        type: 'Feature',
        id: newId,
        properties: {},
        geometry: structuredClone(savedRecord.boundary.geometry),
      })
      draw.changeMode(DRAW_MODES.SIMPLE_SELECT, { featureIds: [newId] })
    }

    setSelectedDrawId(newId)
    setLocalPolygons((prev) =>
      prev.map((item) => (item.drawId === oldDrawId ? persistedRecord : item))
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

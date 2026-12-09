import { useEffect, useRef } from 'react'

const SAVED_SOURCE_ID = 'forest-iq-saved-polygons'
const SAVED_FILL_LAYER_ID = 'forest-iq-saved-polygons-fill'
const SAVED_LINE_LAYER_ID = 'forest-iq-saved-polygons-outline'

const VERTEX_SOURCE_ID = 'forest-iq-selected-vertices'
const VERTEX_LAYER_ID = 'forest-iq-selected-vertices-layer'

const EMPTY_FEATURE_COLLECTION = { type: 'FeatureCollection', features: [] }

function buildSavedFeatureCollection(
  savedForests,
  selectedSavedId,
  hiddenSavedId
) {
  const features = []
  for (const record of savedForests || []) {
    if (
      !record?.id ||
      record.id === hiddenSavedId ||
      record.boundary?.geometry?.type !== 'Polygon'
    ) {
      continue
    }
    features.push({
      type: 'Feature',
      id: record.id,
      properties: {
        id: record.id,
        name: record.name || '',
        isSelected: record.id === selectedSavedId,
      },
      geometry: record.boundary.geometry,
    })
  }
  return {
    type: 'FeatureCollection',
    features,
  }
}

function buildVertexFeatureCollection(selectedPolygon, isEditing) {
  if (!selectedPolygon || isEditing) {
    return EMPTY_FEATURE_COLLECTION
  }

  const ring = selectedPolygon.feature?.geometry?.coordinates?.[0] || []
  const uniqueVertices = ring.length > 1 ? ring.slice(0, -1) : ring

  return {
    type: 'FeatureCollection',
    features: uniqueVertices.map((coords, index) => ({
      type: 'Feature',
      properties: { index },
      geometry: {
        type: 'Point',
        coordinates: coords,
      },
    })),
  }
}

/**
 * Renders:
 * 1) Locked saved database forest polygons (non-draggable, non-editable in View Mode).
 * 2) Non-interactive crisp white-with-forest-green vertex markers for the selected polygon
 *    when not actively vertex-editing, re-attaching whenever the basemap style reloads.
 */
export default function PolygonLayer({
  mapRef,
  isMapReady,
  styleVersion,
  savedForests,
  selectedSavedId,
  hiddenSavedId,
  selectedPolygon,
  isEditing,
  isInteractiveSelectionAllowed,
  onSelectSavedPolygon,
}) {
  const selectionAllowedRef = useRef(isInteractiveSelectionAllowed)
  const onSelectSavedRef = useRef(onSelectSavedPolygon)

  useEffect(() => {
    selectionAllowedRef.current = isInteractiveSelectionAllowed
    onSelectSavedRef.current = onSelectSavedPolygon
  }, [isInteractiveSelectionAllowed, onSelectSavedPolygon])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !isMapReady || styleVersion === 0) {
      return undefined
    }

    try {
      if (!map.getSource(SAVED_SOURCE_ID)) {
        map.addSource(SAVED_SOURCE_ID, {
          type: 'geojson',
          data: EMPTY_FEATURE_COLLECTION,
        })
      }

      const drawPolygonLayerExists = Boolean(map.getLayer('gl-draw-polygon-fill.cold') || map.getLayer('gl-draw-polygon-fill'))
      const beforeDrawLayer = map.getLayer('gl-draw-polygon-fill')
        ? 'gl-draw-polygon-fill'
        : map.getLayer('gl-draw-polygon-fill.cold')
          ? 'gl-draw-polygon-fill.cold'
          : undefined

      if (!map.getLayer(SAVED_FILL_LAYER_ID)) {
        map.addLayer(
          {
            id: SAVED_FILL_LAYER_ID,
            type: 'fill',
            source: SAVED_SOURCE_ID,
            paint: {
              'fill-color': [
                'case',
                ['==', ['get', 'isSelected'], true],
                '#4ADE80',
                '#22C55E',
              ],
              'fill-opacity': [
                'case',
                ['==', ['get', 'isSelected'], true],
                0.32,
                0.18,
              ],
            },
          },
          drawPolygonLayerExists ? beforeDrawLayer : undefined
        )
      }

      if (!map.getLayer(SAVED_LINE_LAYER_ID)) {
        map.addLayer(
          {
            id: SAVED_LINE_LAYER_ID,
            type: 'line',
            source: SAVED_SOURCE_ID,
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': [
                'case',
                ['==', ['get', 'isSelected'], true],
                '#5CE628',
                '#22C55E',
              ],
              'line-width': [
                'case',
                ['==', ['get', 'isSelected'], true],
                3.25,
                2.25,
              ],
            },
          },
          drawPolygonLayerExists ? beforeDrawLayer : undefined
        )
      }

      if (!map.getSource(VERTEX_SOURCE_ID)) {
        map.addSource(VERTEX_SOURCE_ID, {
          type: 'geojson',
          data: EMPTY_FEATURE_COLLECTION,
        })
      }

      if (!map.getLayer(VERTEX_LAYER_ID)) {
        map.addLayer({
          id: VERTEX_LAYER_ID,
          type: 'circle',
          source: VERTEX_SOURCE_ID,
          paint: {
            'circle-radius': 5.5,
            'circle-color': '#FFFFFF',
            'circle-stroke-color': '#14532D',
            'circle-stroke-width': 2.25,
          },
        })
      } else {
        map.moveLayer(VERTEX_LAYER_ID)
      }
    } catch {
      return undefined
    }

    const handleLayerClick = (event) => {
      if (!selectionAllowedRef.current) return
      const clickedFeature = event?.features?.[0]
      const savedId = clickedFeature?.properties?.id
      if (savedId) {
        onSelectSavedRef.current?.(savedId)
      }
    }

    const handleMouseEnter = () => {
      if (!selectionAllowedRef.current) return
      map.getCanvas().style.cursor = 'pointer'
    }

    const handleMouseLeave = () => {
      if (map.getCanvas().style.cursor === 'pointer') {
        map.getCanvas().style.cursor = ''
      }
    }

    map.on('click', SAVED_FILL_LAYER_ID, handleLayerClick)
    map.on('mouseenter', SAVED_FILL_LAYER_ID, handleMouseEnter)
    map.on('mouseleave', SAVED_FILL_LAYER_ID, handleMouseLeave)

    return () => {
      try {
        map.off('click', SAVED_FILL_LAYER_ID, handleLayerClick)
        map.off('mouseenter', SAVED_FILL_LAYER_ID, handleMouseEnter)
        map.off('mouseleave', SAVED_FILL_LAYER_ID, handleMouseLeave)

        if (map.getLayer(VERTEX_LAYER_ID)) {
          map.removeLayer(VERTEX_LAYER_ID)
        }
        if (map.getSource(VERTEX_SOURCE_ID)) {
          map.removeSource(VERTEX_SOURCE_ID)
        }
        if (map.getLayer(SAVED_LINE_LAYER_ID)) {
          map.removeLayer(SAVED_LINE_LAYER_ID)
        }
        if (map.getLayer(SAVED_FILL_LAYER_ID)) {
          map.removeLayer(SAVED_FILL_LAYER_ID)
        }
        if (map.getSource(SAVED_SOURCE_ID)) {
          map.removeSource(SAVED_SOURCE_ID)
        }
      } catch {
        // Ignore teardown errors if map.remove() or setStyle() already disposed layers
      }
    }
  }, [isMapReady, mapRef, styleVersion])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !isMapReady) return

    try {
      const savedSource = map.getSource(SAVED_SOURCE_ID)
      if (savedSource) {
        savedSource.setData(
          buildSavedFeatureCollection(savedForests, selectedSavedId, hiddenSavedId)
        )
      }

      const vertexSource = map.getSource(VERTEX_SOURCE_ID)
      if (vertexSource) {
        vertexSource.setData(buildVertexFeatureCollection(selectedPolygon, isEditing))
      }
      if (map.getLayer(VERTEX_LAYER_ID)) {
        map.moveLayer(VERTEX_LAYER_ID)
      }
    } catch {
      // Ignore while style transition is in flight
    }
  }, [
    hiddenSavedId,
    isEditing,
    isMapReady,
    mapRef,
    savedForests,
    selectedPolygon,
    selectedSavedId,
    styleVersion,
  ])

  return null
}

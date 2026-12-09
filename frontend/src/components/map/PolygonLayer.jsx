import { useEffect } from 'react'

const VERTEX_SOURCE_ID = 'forest-iq-selected-vertices'
const VERTEX_LAYER_ID = 'forest-iq-selected-vertices-layer'

const EMPTY_FEATURE_COLLECTION = { type: 'FeatureCollection', features: [] }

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
 * Renders crisp white-with-forest-green vertex handles for the selected polygon
 * when in view/selection mode, re-attaching whenever the basemap style reloads.
 */
export default function PolygonLayer({
  mapRef,
  isMapReady,
  styleVersion,
  selectedPolygon,
  isEditing,
}) {
  useEffect(() => {
    const map = mapRef.current
    if (!map || !isMapReady || styleVersion === 0) {
      return undefined
    }

    try {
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

    return () => {
      try {
        if (map.getLayer(VERTEX_LAYER_ID)) {
          map.removeLayer(VERTEX_LAYER_ID)
        }
        if (map.getSource(VERTEX_SOURCE_ID)) {
          map.removeSource(VERTEX_SOURCE_ID)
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
      const source = map.getSource(VERTEX_SOURCE_ID)
      if (source) {
        source.setData(buildVertexFeatureCollection(selectedPolygon, isEditing))
      }
      if (map.getLayer(VERTEX_LAYER_ID)) {
        map.moveLayer(VERTEX_LAYER_ID)
      }
    } catch {
      // Ignore while style transition is in flight
    }
  }, [isEditing, isMapReady, mapRef, selectedPolygon, styleVersion])

  return null
}

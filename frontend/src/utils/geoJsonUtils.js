/**
 * Generate a temporary frontend polygon identifier suitable until backend persistence is added.
 */
export function generateTemporaryPolygonId() {
  const randomSuffix = Math.random().toString(36).slice(2, 6).toUpperCase()
  const timeSuffix = Date.now().toString(36).slice(-2).toUpperCase()
  return `FMA-${timeSuffix}${randomSuffix}`
}

/**
 * Ensure polygon ring coordinates are closed and follow GeoJSON [longitude, latitude] order.
 */
export function ensureClosedRing(ring) {
  if (!Array.isArray(ring) || ring.length === 0) return []

  const normalized = ring.map(([lng, lat]) => [
    Number(lng.toFixed(6)),
    Number(lat.toFixed(6)),
  ])

  const first = normalized[0]
  const last = normalized[normalized.length - 1]
  if (first[0] !== last[0] || first[1] !== last[1]) {
    normalized.push([...first])
  }

  return normalized
}

/**
 * Convert a Mapbox GL Draw feature and calculated metrics into a clean GeoJSON Feature object.
 */
export function buildForestGeoJsonFeature(rawFeature, metadata, metrics) {
  const rings = (rawFeature?.geometry?.coordinates || []).map(ensureClosedRing)

  return {
    type: 'Feature',
    id: metadata.id,
    properties: {
      polygon_id: metadata.id,
      status: metadata.status,
      area_hectares: Number(metrics.areaHectares.toFixed(4)),
      area_sq_km: Number(metrics.areaSqKm.toFixed(6)),
      vertex_count: metrics.vertexCount,
      centroid: [
        Number(metrics.centroid.lng.toFixed(6)),
        Number(metrics.centroid.lat.toFixed(6)),
      ],
      created_at: metadata.createdAt,
      updated_at: metadata.updatedAt,
    },
    geometry: {
      type: 'Polygon',
      coordinates: rings,
    },
  }
}

export function formatGeoJsonString(feature) {
  if (!feature) return ''
  return JSON.stringify(feature, null, 2)
}

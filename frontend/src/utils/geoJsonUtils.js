/**
 * Generate a temporary frontend polygon identifier suitable until backend persistence is added.
 */
export function generateTemporaryPolygonId() {
  const randomSuffix = Math.random().toString(36).slice(2, 6).toUpperCase()
  const timeSuffix = Date.now().toString(36).slice(-2).toUpperCase()
  return `FMA-${timeSuffix}${randomSuffix}`
}

/**
 * Generate a UUID v4 identifier for registered forest records.
 */
export function generateForestUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16)
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8
    return value.toString(16)
  })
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
 * Normalize a GeoJSON Polygon feature so all rings are closed and coordinates
 * are standardized to 6-decimal [longitude, latitude] order prior to metric calculation.
 */
export function normalizePolygonFeature(rawFeature) {
  const rings = (rawFeature?.geometry?.coordinates || []).map(ensureClosedRing)

  return {
    ...rawFeature,
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: rings,
    },
  }
}

/**
 * Convert a normalized GeoJSON Polygon feature and calculated metrics into a clean Feature object.
 */
export function buildForestGeoJsonFeature(normalizedFeature, metadata, metrics) {
  const rings = (normalizedFeature?.geometry?.coordinates || []).map(ensureClosedRing)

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

/**
 * Compute [[minLng, minLat], [maxLng, maxLat]] bounding box for a GeoJSON Polygon feature.
 */
export function getPolygonBounds(feature) {
  const ring = feature?.geometry?.coordinates?.[0]
  if (!Array.isArray(ring) || ring.length === 0) return null

  let minLng = Infinity
  let minLat = Infinity
  let maxLng = -Infinity
  let maxLat = -Infinity

  for (const [lng, lat] of ring) {
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue
    if (lng < minLng) minLng = lng
    if (lat < minLat) minLat = lat
    if (lng > maxLng) maxLng = lng
    if (lat > maxLat) maxLat = lat
  }

  if (
    !Number.isFinite(minLng) ||
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLng) ||
    !Number.isFinite(maxLat)
  ) {
    return null
  }

  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ]
}

import { area, centroid, kinks } from '@turf/turf'

const SQ_METERS_PER_HECTARE = 10_000
const SQ_METERS_PER_SQ_KM = 1_000_000

/**
 * Count unique exterior ring vertices of a GeoJSON Polygon (excluding closing coordinate).
 */
export function countPolygonVertices(feature) {
  const ring = feature?.geometry?.coordinates?.[0]
  if (!Array.isArray(ring) || ring.length === 0) {
    return 0
  }

  const first = ring[0]
  const last = ring[ring.length - 1]
  const isClosed =
    Array.isArray(first) &&
    Array.isArray(last) &&
    first[0] === last[0] &&
    first[1] === last[1]

  return isClosed ? Math.max(0, ring.length - 1) : ring.length
}

/**
 * Validate a GeoJSON Polygon feature for completeness, coordinate bounds,
 * self-intersection, and positive geodesic area.
 */
export function validatePolygonGeometry(feature) {
  if (!feature || feature.type !== 'Feature') {
    return { isValid: false, error: 'Invalid GeoJSON object: expected a Feature.' }
  }

  if (!feature.geometry || feature.geometry.type !== 'Polygon') {
    return { isValid: false, error: 'Only Polygon boundaries are supported.' }
  }

  const coordinates = feature.geometry.coordinates
  if (!Array.isArray(coordinates) || coordinates.length === 0) {
    return { isValid: false, error: 'Polygon must contain a valid exterior coordinate ring.' }
  }

  const exteriorRing = coordinates[0]
  if (!Array.isArray(exteriorRing) || exteriorRing.length < 4) {
    return {
      isValid: false,
      error: 'A forest polygon requires at least 3 distinct vertices.',
    }
  }

  for (const coord of exteriorRing) {
    if (!Array.isArray(coord) || coord.length < 2) {
      return { isValid: false, error: 'Polygon contains malformed coordinates.' }
    }
    const [lng, lat] = coord
    if (
      typeof lng !== 'number' ||
      typeof lat !== 'number' ||
      !Number.isFinite(lng) ||
      !Number.isFinite(lat) ||
      lng < -180 ||
      lng > 180 ||
      lat < -90 ||
      lat > 90
    ) {
      return {
        isValid: false,
        error: 'Polygon coordinates must be valid [longitude, latitude] pairs.',
      }
    }
  }

  const uniqueVertices = new Set(
    exteriorRing.map(([lng, lat]) => `${lng.toFixed(7)},${lat.toFixed(7)}`)
  )
  if (uniqueVertices.size < 3) {
    return {
      isValid: false,
      error: 'A forest polygon requires at least 3 distinct vertices.',
    }
  }

  try {
    const selfIntersections = kinks(feature)
    if (selfIntersections.features.length > 0) {
      return {
        isValid: false,
        error: 'Polygon boundaries cannot self-intersect. Please draw a non-crossing boundary.',
      }
    }

    const areaSqMeters = area(feature)
    if (!Number.isFinite(areaSqMeters) || areaSqMeters < 1) {
      return {
        isValid: false,
        error: 'Polygon area must be greater than zero. Place vertices over a valid area.',
      }
    }
  } catch {
    return {
      isValid: false,
      error: 'Unable to validate polygon geometry. Please redraw the boundary.',
    }
  }

  return { isValid: true, error: null }
}

/**
 * Calculate geodesic area (in m², hectares, km²), vertex count, and centroid
 * using Turf.js WGS84 spherical/ellipsoidal calculations.
 */
export function calculatePolygonMetrics(feature) {
  const areaSqMeters = area(feature)
  const areaHectares = areaSqMeters / SQ_METERS_PER_HECTARE
  const areaSqKm = areaSqMeters / SQ_METERS_PER_SQ_KM
  const vertexCount = countPolygonVertices(feature)
  const centroidFeature = centroid(feature)
  const [lng, lat] = centroidFeature.geometry.coordinates

  return {
    areaSqMeters,
    areaHectares,
    areaSqKm,
    vertexCount,
    centroid: { lat, lng },
  }
}

export function formatAreaHectares(hectares) {
  if (!Number.isFinite(hectares)) return '—'
  const maximumFractionDigits = hectares >= 100 ? 1 : 2
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits,
  }).format(hectares)} ha`
}

export function formatAreaSqKm(sqKm) {
  if (!Number.isFinite(sqKm)) return '—'
  const maximumFractionDigits = sqKm >= 10 ? 2 : 4
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits,
  }).format(sqKm)} km²`
}

export function formatCentroidCoordinates(centroidCoords) {
  if (
    !centroidCoords ||
    !Number.isFinite(centroidCoords.lat) ||
    !Number.isFinite(centroidCoords.lng)
  ) {
    return '—'
  }

  const latDir = centroidCoords.lat >= 0 ? 'N' : 'S'
  const lngDir = centroidCoords.lng >= 0 ? 'E' : 'W'

  return `${Math.abs(centroidCoords.lat).toFixed(4)}° ${latDir}, ${Math.abs(
    centroidCoords.lng
  ).toFixed(4)}° ${lngDir}`
}

/**
 * Parse direct "lat, lng" coordinate input from the search field.
 */
export function parseCoordinateQuery(query) {
  if (typeof query !== 'string') return null
  const match = query
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/)
  if (!match) return null

  const lat = Number(match[1])
  const lng = Number(match[2])
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null
  }

  return { lat, lng }
}

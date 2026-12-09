import axios from 'axios'
import { GEOCODING_CONFIG } from '../constants/mapConfig'
import { parseCoordinateQuery } from '../utils/geoUtils'

const geocodingClient = axios.create({
  timeout: 8000,
  headers: {
    Accept: 'application/json',
  },
})

/**
 * Search geographical locations using the configured geocoding provider
 * (defaults to OpenStreetMap Nominatim; also supports direct "lat, lng" coordinates).
 */
export async function searchLocations(query, signal) {
  const trimmed = (query || '').trim()
  if (trimmed.length < 2) {
    return []
  }

  const directCoords = parseCoordinateQuery(trimmed)
  if (directCoords) {
    return [
      {
        id: `coords-${directCoords.lat}-${directCoords.lng}`,
        name: `${directCoords.lat.toFixed(4)}, ${directCoords.lng.toFixed(4)}`,
        displayName: `Coordinates (${directCoords.lat.toFixed(4)}°, ${directCoords.lng.toFixed(4)}°)`,
        lat: directCoords.lat,
        lng: directCoords.lng,
        boundingBox: null,
        type: 'Coordinates',
      },
    ]
  }

  const params = {
    q: trimmed,
    format: 'jsonv2',
    limit: 6,
    addressdetails: 1,
  }

  if (GEOCODING_CONFIG.apiKey) {
    params.key = GEOCODING_CONFIG.apiKey
  }

  const response = await geocodingClient.get(GEOCODING_CONFIG.apiUrl, {
    params,
    signal,
  })

  if (!Array.isArray(response.data)) {
    return []
  }

  return response.data.map((item) => {
    const rawBbox = Array.isArray(item.boundingbox) ? item.boundingbox : null
    // Nominatim boundingbox is [southLat, northLat, westLng, eastLng]
    const boundingBox =
      rawBbox && rawBbox.length === 4
        ? [
            [Number(rawBbox[2]), Number(rawBbox[0])],
            [Number(rawBbox[3]), Number(rawBbox[1])],
          ]
        : null

    return {
      id: String(item.place_id ?? `${item.lat}-${item.lon}`),
      name: item.name || item.display_name?.split(',')[0] || trimmed,
      displayName: item.display_name || trimmed,
      lat: Number(item.lat),
      lng: Number(item.lon),
      boundingBox,
      type: item.type || item.class || 'Place',
    }
  })
}

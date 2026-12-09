export const DEFAULT_MAP_CENTER = [0, 20]
export const DEFAULT_MAP_ZOOM = 1.8
export const MIN_MAP_ZOOM = 1.2
export const MAX_MAP_ZOOM = 19

export const MAPTILER_API_KEY = (
  import.meta.env.VITE_MAPTILER_API_KEY || ''
).trim()

export const MAP_STYLE_IDS = {
  SATELLITE: 'satellite',
  SATELLITE_LABELS: 'satellite-labels',
  STREETS: 'streets',
}

export const MAP_STYLE_OPTIONS = [
  {
    id: MAP_STYLE_IDS.SATELLITE,
    label: 'Satellite',
    description: 'High-resolution satellite imagery',
  },
  {
    id: MAP_STYLE_IDS.SATELLITE_LABELS,
    label: 'Satellite + Labels',
    description: 'Satellite imagery with place & road labels',
  },
  {
    id: MAP_STYLE_IDS.STREETS,
    label: 'Streets',
    description: 'Clean vector geographical map',
  },
]

const CUSTOM_SATELLITE_URL = (
  import.meta.env.VITE_MAP_STYLE_SATELLITE_URL || ''
).trim()
const CUSTOM_HYBRID_URL = (
  import.meta.env.VITE_MAP_STYLE_HYBRID_URL || ''
).trim()
const CUSTOM_STREETS_URL = (
  import.meta.env.VITE_MAP_STYLE_STREETS_URL || ''
).trim()

const ESRI_SATELLITE_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const ESRI_LABELS_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'
const ESRI_ATTRIBUTION =
  'Powered by Esri | Sources: Esri, Maxar, Earthstar Geographics, and the GIS User Community'
const OPENFREEMAP_LIBERTY_STYLE = 'https://tiles.openfreemap.org/styles/liberty'

function buildEsriSatelliteStyle(includeLabels = false) {
  const sources = {
    'esri-world-imagery': {
      type: 'raster',
      tiles: [ESRI_SATELLITE_TILES],
      tileSize: 256,
      attribution: ESRI_ATTRIBUTION,
      maxzoom: MAX_MAP_ZOOM,
    },
  }

  const layers = [
    {
      id: 'esri-world-imagery-layer',
      type: 'raster',
      source: 'esri-world-imagery',
      minzoom: 0,
      maxzoom: 22,
      paint: {
        'raster-fade-duration': 150,
      },
    },
  ]

  if (includeLabels) {
    sources['esri-reference-labels'] = {
      type: 'raster',
      tiles: [ESRI_LABELS_TILES],
      tileSize: 256,
      attribution: ESRI_ATTRIBUTION,
      maxzoom: MAX_MAP_ZOOM,
    }
    layers.push({
      id: 'esri-reference-labels-layer',
      type: 'raster',
      source: 'esri-reference-labels',
      minzoom: 0,
      maxzoom: 22,
      paint: {
        'raster-opacity': 0.95,
      },
    })
  }

  return {
    version: 8,
    sources,
    layers,
  }
}

export function getMapStyleById(styleId = MAP_STYLE_IDS.SATELLITE) {
  if (styleId === MAP_STYLE_IDS.SATELLITE) {
    if (CUSTOM_SATELLITE_URL) return CUSTOM_SATELLITE_URL
    if (MAPTILER_API_KEY) {
      return `https://api.maptiler.com/maps/satellite/style.json?key=${encodeURIComponent(
        MAPTILER_API_KEY
      )}`
    }
    return buildEsriSatelliteStyle(false)
  }

  if (styleId === MAP_STYLE_IDS.SATELLITE_LABELS) {
    if (CUSTOM_HYBRID_URL) return CUSTOM_HYBRID_URL
    if (MAPTILER_API_KEY) {
      return `https://api.maptiler.com/maps/hybrid/style.json?key=${encodeURIComponent(
        MAPTILER_API_KEY
      )}`
    }
    return buildEsriSatelliteStyle(true)
  }

  if (styleId === MAP_STYLE_IDS.STREETS) {
    if (CUSTOM_STREETS_URL) return CUSTOM_STREETS_URL
    if (MAPTILER_API_KEY) {
      return `https://api.maptiler.com/maps/streets-v2/style.json?key=${encodeURIComponent(
        MAPTILER_API_KEY
      )}`
    }
    return OPENFREEMAP_LIBERTY_STYLE
  }

  return buildEsriSatelliteStyle(false)
}

export function getActiveMapProviderName() {
  if (CUSTOM_SATELLITE_URL || CUSTOM_HYBRID_URL || CUSTOM_STREETS_URL) {
    return 'Custom Style Provider'
  }
  if (MAPTILER_API_KEY) {
    return 'MapTiler'
  }
  return 'Esri World Imagery & OpenFreeMap'
}

export const GEOCODING_CONFIG = {
  apiUrl: (
    import.meta.env.VITE_GEOCODING_API_URL ||
    'https://nominatim.openstreetmap.org/search'
  ).trim(),
  apiKey: (import.meta.env.VITE_GEOCODING_API_KEY || '').trim(),
}

export const DRAW_MODES = {
  SIMPLE_SELECT: 'simple_select',
  DIRECT_SELECT: 'direct_select',
  DRAW_POLYGON: 'draw_polygon',
}

export const FOREST_EDIT_STATES = {
  VIEW_MODE: 'VIEW_MODE',
  EDITING_EXISTING_POLYGON: 'EDITING_EXISTING_POLYGON',
  POLYGON_REMOVED: 'POLYGON_REMOVED',
  DRAWING_REPLACEMENT: 'DRAWING_REPLACEMENT',
  EDITING_REPLACEMENT: 'EDITING_REPLACEMENT',
  SAVING: 'SAVING',
  SAVE_SUCCESS: 'SAVE_SUCCESS',
  CANCELLED: 'CANCELLED',
}

export const FOREST_DRAW_STYLES = [
  // Polygon fill (brighter lime-green when selected, subtle emerald when unselected)
  {
    id: 'gl-draw-polygon-fill',
    type: 'fill',
    filter: ['all', ['==', '$type', 'Polygon']],
    paint: {
      'fill-color': [
        'case',
        ['==', ['get', 'active'], 'true'],
        '#4ADE80',
        '#22C55E',
      ],
      'fill-opacity': [
        'case',
        ['==', ['get', 'active'], 'true'],
        0.34,
        0.2,
      ],
    },
  },
  // Polygon and active drawing line stroke (high-contrast over satellite imagery)
  {
    id: 'gl-draw-lines',
    type: 'line',
    filter: ['any', ['==', '$type', 'LineString'], ['==', '$type', 'Polygon']],
    layout: {
      'line-cap': 'round',
      'line-join': 'round',
    },
    paint: {
      'line-color': [
        'case',
        ['==', ['get', 'active'], 'true'],
        '#5CE628',
        '#22C55E',
      ],
      'line-dasharray': [
        'case',
        ['all', ['==', ['get', 'active'], 'true'], ['==', ['get', 'mode'], 'draw_polygon']],
        ['literal', [0.2, 2]],
        ['literal', [2, 0]],
      ],
      'line-width': [
        'case',
        ['==', ['get', 'active'], 'true'],
        3.25,
        2.5,
      ],
    },
  },
  // Vertex handles during drawing or direct_select editing
  {
    id: 'gl-draw-vertex-outer',
    type: 'circle',
    filter: [
      'all',
      ['==', '$type', 'Point'],
      ['==', 'meta', 'vertex'],
      ['!=', 'mode', 'simple_select'],
    ],
    paint: {
      'circle-radius': [
        'case',
        ['==', ['get', 'active'], 'true'],
        8,
        6,
      ],
      'circle-color': '#FFFFFF',
      'circle-stroke-color': '#14532D',
      'circle-stroke-width': 2.5,
    },
  },
  // Midpoint handles in direct_select mode (click/drag to insert a new vertex)
  {
    id: 'gl-draw-midpoint',
    type: 'circle',
    filter: ['all', ['==', 'meta', 'midpoint']],
    paint: {
      'circle-radius': 4.5,
      'circle-color': '#84CC16',
      'circle-stroke-color': '#FFFFFF',
      'circle-stroke-width': 1.5,
    },
  },
  // Point feature fallback
  {
    id: 'gl-draw-point-outer',
    type: 'circle',
    filter: ['all', ['==', '$type', 'Point'], ['==', 'meta', 'feature']],
    paint: {
      'circle-radius': 6,
      'circle-color': '#FFFFFF',
      'circle-stroke-color': '#15803D',
      'circle-stroke-width': 2,
    },
  },
]

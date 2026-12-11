import {
  AlertTriangle,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Layers,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
  Satellite,
  X,
} from 'lucide-react'
import {
  AttributionControl,
  Map as MapLibreMap,
  ScaleControl,
  setWorkerUrl,
} from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DEFAULT_MAP_CENTER,
  MAP_STYLE_IDS,
  MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
  getMapStyleById,
} from '../../constants/mapConfig'
import { getPolygonBounds } from '../../utils/geoJsonUtils'

setWorkerUrl(maplibreWorkerUrl)

const SATELLITE_SOURCE_ID = 'forest-iq-ee-s2-source'
const SATELLITE_LAYER_ID = 'forest-iq-ee-s2-layer'
const BOUNDARY_SOURCE_ID = 'forest-iq-analysis-boundary-source'
const BOUNDARY_FILL_LAYER_ID = 'forest-iq-analysis-boundary-fill'
const BOUNDARY_OUTLINE_LAYER_ID = 'forest-iq-analysis-boundary-outline'

const CONTEXT_STYLE_OPTIONS = [
  { id: 'streets', label: 'Streets' },
  { id: 'satellite', label: 'Basemap' },
  { id: 'dark-canvas', label: 'Dark' },
]

const DARK_CANVAS_STYLE = {
  version: 8,
  sources: {},
  layers: [
    {
      id: 'dark-canvas-background',
      type: 'background',
      paint: { 'background-color': '#0f172a' },
    },
  ],
}

function resolveContextStyle(contextStyleId) {
  if (contextStyleId === 'dark-canvas') {
    return DARK_CANVAS_STYLE
  }
  if (contextStyleId === 'satellite') {
    return getMapStyleById(MAP_STYLE_IDS.SATELLITE)
  }
  return getMapStyleById(MAP_STYLE_IDS.STREETS)
}

function formatReadableDate(isoDate) {
  if (!isoDate) return '—'
  const parts = isoDate.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(dt)
}

function removeSatelliteLayer(map) {
  try {
    if (map.getLayer(SATELLITE_LAYER_ID)) {
      map.removeLayer(SATELLITE_LAYER_ID)
    }
    if (map.getSource(SATELLITE_SOURCE_ID)) {
      map.removeSource(SATELLITE_SOURCE_ID)
    }
  } catch {
    // Ignore cleanup races during style swaps or unmount
  }
}

function ensureBoundaryOverlay(map, boundaryFeature) {
  const geojson =
    boundaryFeature?.geometry?.type === 'Polygon'
      ? { type: 'FeatureCollection', features: [boundaryFeature] }
      : { type: 'FeatureCollection', features: [] }

  const existingSource = map.getSource(BOUNDARY_SOURCE_ID)
  if (existingSource) {
    existingSource.setData(geojson)
  } else {
    map.addSource(BOUNDARY_SOURCE_ID, {
      type: 'geojson',
      data: geojson,
    })
  }

  if (!map.getLayer(BOUNDARY_FILL_LAYER_ID)) {
    map.addLayer({
      id: BOUNDARY_FILL_LAYER_ID,
      type: 'fill',
      source: BOUNDARY_SOURCE_ID,
      paint: {
        'fill-color': '#4ADE80',
        'fill-opacity': 0.04,
      },
    })
  }

  if (!map.getLayer(BOUNDARY_OUTLINE_LAYER_ID)) {
    map.addLayer({
      id: BOUNDARY_OUTLINE_LAYER_ID,
      type: 'line',
      source: BOUNDARY_SOURCE_ID,
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#5CE628',
        'line-width': 3,
      },
    })
  }
}

export default function SatelliteImageViewer({
  forest,
  selectedImage,
  visualization,
  isLoadingVisualization,
  visualizationError,
  observations = [],
  onSelectObservation,
  onRetryVisualization,
  onBackToObservations,
  onCloseViewer,
}) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const activeTileUrlRef = useRef(null)
  const appliedTileUrlRef = useRef(null)
  const fittedForestIdRef = useRef(null)
  const styleSeqRef = useRef(0)

  const [contextStyleId, setContextStyleId] = useState('streets')
  const [isMapReady, setIsMapReady] = useState(false)
  const [mapInitError, setMapInitError] = useState(null)
  const [styleVersion, setStyleVersion] = useState(0)
  const [loadedTileUrl, setLoadedTileUrl] = useState(null)
  const [tileErrorState, setTileErrorState] = useState(null)

  const activeTileUrl = !isLoadingVisualization
    ? visualization?.tile_url_template || null
    : null

  useEffect(() => {
    activeTileUrlRef.current = activeTileUrl
  }, [activeTileUrl])

  const initialBounds = useMemo(
    () => getPolygonBounds(forest?.boundary),
    [forest?.boundary]
  )

  // Initialize a single MapLibre instance for the lifetime of the open viewer
  useEffect(() => {
    const container = containerRef.current
    if (!container || mapRef.current) {
      return undefined
    }

    const startCenter =
      forest?.centroid &&
      Number.isFinite(forest.centroid.longitude) &&
      Number.isFinite(forest.centroid.latitude)
        ? [forest.centroid.longitude, forest.centroid.latitude]
        : DEFAULT_MAP_CENTER

    let map
    try {
      map = new MapLibreMap({
        container,
        style: resolveContextStyle('streets'),
        center: startCenter,
        zoom: 12,
        minZoom: MIN_MAP_ZOOM,
        maxZoom: MAX_MAP_ZOOM,
        attributionControl: false,
        renderWorldCopies: false,
      })
    } catch (err) {
      const msg =
        err?.message ||
        'Unable to initialize WebGL2 map viewer in this browser environment.'
      queueMicrotask(() => setMapInitError(msg))
      return undefined
    }

    mapRef.current = map
    map.addControl(new AttributionControl({ compact: true }), 'bottom-right')
    map.addControl(
      new ScaleControl({ maxWidth: 110, unit: 'metric' }),
      'bottom-left'
    )

    const markTilesLoadedIfComplete = () => {
      const targetUrl = activeTileUrlRef.current
      if (!targetUrl || !map.getSource(SATELLITE_SOURCE_ID)) return
      try {
        if (map.isSourceLoaded(SATELLITE_SOURCE_ID)) {
          setLoadedTileUrl(targetUrl)
        }
      } catch {
        // Ignore transient checks while style reloads
      }
    }

    const handleLoad = () => {
      setIsMapReady(true)
      setStyleVersion((prev) => prev + 1)
    }

    const handleSourceData = (event) => {
      if (event?.sourceId === SATELLITE_SOURCE_ID) {
        markTilesLoadedIfComplete()
      }
    }

    const handleIdle = () => {
      markTilesLoadedIfComplete()
    }

    const handleError = (event) => {
      if (event?.sourceId === SATELLITE_SOURCE_ID) {
        const targetUrl = activeTileUrlRef.current
        if (targetUrl) {
          setTileErrorState({
            url: targetUrl,
            message:
              'Unable to load Sentinel-2 raster tiles from the server. You can retry or switch observations.',
          })
        }
        return
      }

      // If an external basemap style fails to load, gracefully fall back to clean dark canvas
      if (!map.loaded() && event?.error) {
        try {
          map.setStyle(DARK_CANVAS_STYLE, { diff: false })
        } catch {
          // Ignore fallback errors
        }
      }
    }

    map.on('load', handleLoad)
    map.on('sourcedata', handleSourceData)
    map.on('idle', handleIdle)
    map.on('error', handleError)

    const resizeObserver = new ResizeObserver(() => {
      if (mapRef.current) {
        mapRef.current.resize()
      }
    })
    resizeObserver.observe(container)

    return () => {
      resizeObserver.disconnect()
      map.off('load', handleLoad)
      map.off('sourcedata', handleSourceData)
      map.off('idle', handleIdle)
      map.off('error', handleError)
      removeSatelliteLayer(map)
      map.remove()
      mapRef.current = null
      appliedTileUrlRef.current = null
      fittedForestIdRef.current = null
      setIsMapReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Synchronize boundary overlay and Earth Engine Sentinel-2 raster source/layer
  useEffect(() => {
    const map = mapRef.current
    if (!map || !isMapReady || styleVersion === 0) {
      return
    }

    ensureBoundaryOverlay(map, forest?.boundary)

    // Fit map cleanly to the registered forest boundary when first opened or forest changes
    if (forest?.id && fittedForestIdRef.current !== forest.id && initialBounds) {
      fittedForestIdRef.current = forest.id
      map.fitBounds(initialBounds, {
        padding: { top: 48, right: 48, bottom: 56, left: 48 },
        maxZoom: 14.5,
        duration: 450,
      })
    }

    if (!activeTileUrl) {
      removeSatelliteLayer(map)
      appliedTileUrlRef.current = null
      return
    }

    const sourceExists = Boolean(map.getSource(SATELLITE_SOURCE_ID))
    const layerExists = Boolean(map.getLayer(SATELLITE_LAYER_ID))
    if (
      sourceExists &&
      layerExists &&
      appliedTileUrlRef.current === activeTileUrl
    ) {
      return
    }

    removeSatelliteLayer(map)
    appliedTileUrlRef.current = activeTileUrl

    map.addSource(SATELLITE_SOURCE_ID, {
      type: 'raster',
      tiles: [activeTileUrl],
      tileSize: visualization?.tile_size || 256,
      maxzoom: MAX_MAP_ZOOM,
      attribution:
        'Sentinel-2 SR Harmonized (COPERNICUS) via Google Earth Engine',
    })

    const beforeLayer = map.getLayer(BOUNDARY_FILL_LAYER_ID)
      ? BOUNDARY_FILL_LAYER_ID
      : BOUNDARY_OUTLINE_LAYER_ID

    map.addLayer(
      {
        id: SATELLITE_LAYER_ID,
        type: 'raster',
        source: SATELLITE_SOURCE_ID,
        paint: {
          'raster-opacity': 1,
          'raster-fade-duration': 150,
        },
      },
      beforeLayer
    )
  }, [
    activeTileUrl,
    forest?.boundary,
    forest?.id,
    initialBounds,
    isMapReady,
    styleVersion,
    visualization?.tile_size,
  ])

  const handleStyleSwitch = useCallback(
    (nextStyleId) => {
      const map = mapRef.current
      if (!map || nextStyleId === contextStyleId) return

      const seq = ++styleSeqRef.current
      const camera = {
        center: map.getCenter(),
        zoom: map.getZoom(),
        bearing: map.getBearing(),
        pitch: map.getPitch(),
      }

      setContextStyleId(nextStyleId)
      appliedTileUrlRef.current = null

      map.once('style.load', () => {
        if (styleSeqRef.current !== seq) return
        map.jumpTo(camera)
        setStyleVersion((prev) => prev + 1)
      })

      map.setStyle(resolveContextStyle(nextStyleId), { diff: false })
    },
    [contextStyleId]
  )

  const handleFitBoundary = useCallback(() => {
    const map = mapRef.current
    if (!map || !initialBounds) return
    map.fitBounds(initialBounds, {
      padding: { top: 48, right: 48, bottom: 56, left: 48 },
      maxZoom: 14.5,
      duration: 450,
    })
  }, [initialBounds])

  const handleZoomIn = useCallback(() => {
    mapRef.current?.zoomIn({ duration: 220 })
  }, [])

  const handleZoomOut = useCallback(() => {
    mapRef.current?.zoomOut({ duration: 220 })
  }, [])

  const handleRetryTiles = useCallback(() => {
    const map = mapRef.current
    setTileErrorState(null)
    if (map) {
      removeSatelliteLayer(map)
      appliedTileUrlRef.current = null
    }
    onRetryVisualization?.()
  }, [onRetryVisualization])

  const displayMeta = visualization || selectedImage
  const activeImageId = displayMeta?.image_id || selectedImage?.image_id
  const currentObsIndex = observations.findIndex(
    (obs) => obs.image_id === activeImageId
  )
  const newerObservation =
    currentObsIndex > 0 ? observations[currentObsIndex - 1] : null
  const olderObservation =
    currentObsIndex >= 0 && currentObsIndex < observations.length - 1
      ? observations[currentObsIndex + 1]
      : null

  const activeTileError =
    tileErrorState && tileErrorState.url === activeTileUrl
      ? tileErrorState.message
      : null

  const isRenderingTiles = Boolean(
    activeTileUrl && loadedTileUrl !== activeTileUrl && !activeTileError
  )

  const visBands = visualization?.visualization?.bands?.join(' · ') || 'B4 · B3 · B2'
  const visMin = visualization?.visualization?.min ?? 0
  const visMax = visualization?.visualization?.max ?? 3000
  const visGamma = visualization?.visualization?.gamma ?? 1.2

  const cloudValue =
    displayMeta?.cloud_percentage !== null &&
    displayMeta?.cloud_percentage !== undefined &&
    Number.isFinite(Number(displayMeta.cloud_percentage))
      ? `${Number(displayMeta.cloud_percentage).toFixed(1)}%`
      : 'Not available'

  return (
    <section
      aria-label="Sentinel-2 Satellite Image Viewer"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
    >
      {/* Viewer Header */}
      <div className="flex flex-col justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4 lg:flex-row lg:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-[#EAF7EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#15612B]">
              <Satellite className="h-3 w-3" aria-hidden="true" />
              <span>Sentinel-2 True Color RGB</span>
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
              {displayMeta?.spacecraft_name || 'Sentinel-2'}
            </span>
            {displayMeta?.mgrs_tile && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                Tile {displayMeta.mgrs_tile}
              </span>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-base font-bold text-slate-900">
              {forest?.name} — {formatReadableDate(displayMeta?.acquisition_date)}
            </h2>
            <span
              title="Scene-level CLOUDY_PIXEL_PERCENTAGE"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600"
            >
              <Cloud className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>Scene cloudiness: {cloudValue}</span>
            </span>
          </div>

          {activeImageId && (
            <p className="mt-1 truncate font-mono text-[11px] text-slate-500">
              Image ID: {activeImageId}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {observations.length > 1 && onSelectObservation && (
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => newerObservation && onSelectObservation(newerObservation)}
                disabled={!newerObservation || isLoadingVisualization}
                title="View newer observation on this page"
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Newer</span>
              </button>
              <span className="px-1.5 text-[11px] font-medium text-slate-400">|</span>
              <button
                type="button"
                onClick={() => olderObservation && onSelectObservation(olderObservation)}
                disabled={!olderObservation || isLoadingVisualization}
                title="View older observation on this page"
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span>Older</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onBackToObservations}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <ArrowDown className="h-3.5 w-3.5 text-[#15612B]" aria-hidden="true" />
            <span>Back to Observations</span>
          </button>

          <button
            type="button"
            onClick={onCloseViewer}
            aria-label="Close satellite viewer"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Interactive MapLibre Canvas */}
      <div className="relative h-[460px] w-full bg-slate-900 sm:h-[500px]">
        <div
          ref={containerRef}
          className="h-full w-full"
          aria-label="Sentinel-2 True Color RGB satellite imagery map"
        />

        {/* Top-left Context Basemap Switcher */}
        <div className="pointer-events-none absolute top-3.5 left-3.5 z-10 flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-md backdrop-blur-sm">
          <span className="inline-flex items-center gap-1 px-2 text-[11px] font-semibold text-slate-500">
            <Layers className="h-3.5 w-3.5 text-[#15612B]" aria-hidden="true" />
            <span className="hidden sm:inline">Context</span>
          </span>
          {CONTEXT_STYLE_OPTIONS.map((option) => {
            const active = contextStyleId === option.id
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleStyleSwitch(option.id)}
                className={`pointer-events-auto rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#15612B] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {option.label}
              </button>
            )
          })}
        </div>

        {/* Top-right Map Controls */}
        <div className="absolute top-3.5 right-3.5 z-10 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in satellite viewer"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-slate-700 shadow-md transition hover:bg-white"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out satellite viewer"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-slate-700 shadow-md transition hover:bg-white"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleFitBoundary}
            aria-label="Fit map to forest boundary"
            title="Fit map to registered forest boundary"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-[#15612B] shadow-md transition hover:bg-white"
          >
            <Maximize2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Bottom-left True Color RGB Legend */}
        <div className="pointer-events-none absolute bottom-10 left-3.5 z-10 max-w-xs rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-xs shadow-md backdrop-blur-sm">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-gradient-to-tr from-rose-500 via-emerald-500 to-sky-500" />
            <span>True Color RGB</span>
          </div>
          <p className="mt-1 font-mono text-[11px] text-slate-600">
            Bands: {visBands} · SR {visMin}–{visMax} · γ {visGamma}
          </p>
          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-600">
            <span className="inline-block h-0.5 w-4 rounded bg-[#5CE628]" />
            <span>Registered Forest Boundary Overlay</span>
          </div>
        </div>

        {/* Loading Overlay (metadata request OR MapLibre tile fetch) */}
        {(isLoadingVisualization || isRenderingTiles) &&
          !visualizationError &&
          !activeTileError &&
          !mapInitError && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-slate-950/25 backdrop-blur-[1px]"
            >
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white/95 px-4 py-2.5 text-xs font-semibold text-slate-800 shadow-lg">
                <Loader2
                  className="h-4 w-4 animate-spin text-[#15612B]"
                  aria-hidden="true"
                />
                <span>
                  {isLoadingVisualization
                    ? 'Preparing Sentinel-2 visualization from Google Earth Engine...'
                    : 'Loading Sentinel-2 RGB imagery tiles...'}
                </span>
              </div>
            </div>
          )}

        {/* Visualization or Tile Error Overlay */}
        {(visualizationError || activeTileError || mapInitError) && (
          <div
            role="alert"
            className="absolute inset-x-4 bottom-4 z-30 mx-auto flex max-w-xl flex-col justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/95 px-4 py-3 text-xs text-rose-800 shadow-lg backdrop-blur-sm sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">
                  Satellite Visualization Unavailable
                </p>
                <p className="mt-0.5 text-rose-700">
                  {visualizationError || activeTileError || mapInitError}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRetryTiles}
              className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 sm:self-center"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

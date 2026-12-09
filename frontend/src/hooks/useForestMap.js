import {
  AttributionControl,
  Map as MapLibreMap,
  ScaleControl,
  setWorkerUrl,
} from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  MAP_STYLE_IDS,
  MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
  getMapStyleById,
} from '../constants/mapConfig'

setWorkerUrl(maplibreWorkerUrl)

export function useForestMap() {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const styleChangeSeqRef = useRef(0)

  const [mapStyleId, setMapStyleId] = useState(MAP_STYLE_IDS.SATELLITE)
  const [isMapReady, setIsMapReady] = useState(false)
  const [isMapLoading, setIsMapLoading] = useState(true)
  const [mapError, setMapError] = useState(null)
  const [styleVersion, setStyleVersion] = useState(0)

  useEffect(() => {
    const container = containerRef.current
    if (!container || mapRef.current) {
      return undefined
    }

    const map = new MapLibreMap({
      container,
      style: getMapStyleById(MAP_STYLE_IDS.SATELLITE),
      center: DEFAULT_MAP_CENTER,
      zoom: DEFAULT_MAP_ZOOM,
      minZoom: MIN_MAP_ZOOM,
      maxZoom: MAX_MAP_ZOOM,
      attributionControl: false,
      renderWorldCopies: true,
    })

    mapRef.current = map
    map.addControl(new AttributionControl({ compact: true }), 'bottom-right')
    map.addControl(
      new ScaleControl({ maxWidth: 110, unit: 'metric' }),
      'bottom-left'
    )

    const handleLoad = () => {
      setIsMapReady(true)
      setIsMapLoading(false)
      setMapError(null)
      setStyleVersion((prev) => prev + 1)
    }

    const handleError = (event) => {
      const status = event?.error?.status
      if (status === 401 || status === 403) {
        setMapError(
          'Map provider authentication failed. Check VITE_MAPTILER_API_KEY or switch map style.'
        )
        setIsMapLoading(false)
        return
      }

      if (event?.error?.message && !map.loaded()) {
        setMapError(
          'Unable to load basemap tiles. Please check your network connection or provider settings.'
        )
        setIsMapLoading(false)
      }
    }

    map.on('load', handleLoad)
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
      map.off('error', handleError)
      map.remove()
      mapRef.current = null
      setIsMapReady(false)
    }
  }, [])

  const changeMapStyle = useCallback(
    (nextStyleId, { onBeforeStyleChange, onAfterStyleLoad } = {}) => {
      const map = mapRef.current
      if (!map || nextStyleId === mapStyleId) {
        return
      }

      const seq = ++styleChangeSeqRef.current
      const cameraSnapshot = {
        center: map.getCenter(),
        zoom: map.getZoom(),
        bearing: map.getBearing(),
        pitch: map.getPitch(),
      }

      setMapError(null)
      setIsMapLoading(true)
      setMapStyleId(nextStyleId)

      onBeforeStyleChange?.()

      let restored = false
      const completeStyleRestore = () => {
        if (restored || styleChangeSeqRef.current !== seq) return
        restored = true
        onAfterStyleLoad?.()
        setStyleVersion((prev) => prev + 1)
        setIsMapLoading(false)
      }

      const handleStyleLoad = () => {
        if (styleChangeSeqRef.current !== seq) return
        map.jumpTo(cameraSnapshot)

        if (map.loaded()) {
          completeStyleRestore()
        } else {
          map.once('idle', completeStyleRestore)
        }
      }

      map.once('style.load', handleStyleLoad)
      map.setStyle(getMapStyleById(nextStyleId), { diff: false })
    },
    [mapStyleId]
  )

  const zoomIn = useCallback(() => {
    mapRef.current?.zoomIn({ duration: 250 })
  }, [])

  const zoomOut = useCallback(() => {
    mapRef.current?.zoomOut({ duration: 250 })
  }, [])

  const resetNorth = useCallback(() => {
    mapRef.current?.easeTo({
      bearing: 0,
      pitch: 0,
      duration: 400,
    })
  }, [])

  const resetView = useCallback(() => {
    mapRef.current?.flyTo({
      center: DEFAULT_MAP_CENTER,
      zoom: DEFAULT_MAP_ZOOM,
      bearing: 0,
      pitch: 0,
      duration: 700,
    })
  }, [])

  const centerOnCurrentLocation = useCallback(() => {
    const map = mapRef.current
    if (!map) return

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMapError('Geolocation is not supported by this browser.')
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setMapError(null)
        map.flyTo({
          center: [position.coords.longitude, position.coords.latitude],
          zoom: 12,
          duration: 900,
        })
      },
      () => {
        setMapError(
          'Unable to access current location. Allow location permission or use Search.'
        )
      },
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }, [])

  const flyToLocation = useCallback((location) => {
    const map = mapRef.current
    if (!map || !location) return

    if (Array.isArray(location.boundingBox) && location.boundingBox.length === 2) {
      const [[west, south], [east, north]] = location.boundingBox
      const span = Math.max(Math.abs(east - west), Math.abs(north - south))
      if (Number.isFinite(span) && span > 0.002) {
        map.fitBounds(location.boundingBox, {
          padding: 64,
          maxZoom: 14,
          duration: 900,
        })
        return
      }
    }

    map.flyTo({
      center: [location.lng, location.lat],
      zoom: location.type === 'Coordinates' ? 12 : 11,
      duration: 900,
    })
  }, [])

  const fitPolygonBounds = useCallback((feature) => {
    const map = mapRef.current
    const ring = feature?.geometry?.coordinates?.[0]
    if (!map || !Array.isArray(ring) || ring.length === 0) return

    let minLng = Infinity
    let minLat = Infinity
    let maxLng = -Infinity
    let maxLat = -Infinity

    for (const [lng, lat] of ring) {
      if (lng < minLng) minLng = lng
      if (lat < minLat) minLat = lat
      if (lng > maxLng) maxLng = lng
      if (lat > maxLat) maxLat = lat
    }

    if (
      Number.isFinite(minLng) &&
      Number.isFinite(minLat) &&
      Number.isFinite(maxLng) &&
      Number.isFinite(maxLat)
    ) {
      map.fitBounds(
        [
          [minLng, minLat],
          [maxLng, maxLat],
        ],
        { padding: 80, maxZoom: 15, duration: 800 }
      )
    }
  }, [])

  const dismissMapError = useCallback(() => {
    setMapError(null)
  }, [])

  return {
    containerRef,
    mapRef,
    mapStyleId,
    isMapReady,
    isMapLoading,
    mapError,
    styleVersion,
    changeMapStyle,
    zoomIn,
    zoomOut,
    resetNorth,
    resetView,
    centerOnCurrentLocation,
    flyToLocation,
    fitPolygonBounds,
    dismissMapError,
  }
}

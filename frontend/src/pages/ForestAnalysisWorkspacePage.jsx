import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Info,
  Layers,
  Menu,
  RefreshCw,
  Satellite,
  SquareDashed,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import SatelliteImageViewer from '../components/analysis/SatelliteImageViewer'
import SatelliteObservationsTable from '../components/analysis/SatelliteObservationsTable'
import Sidebar from '../components/layout/Sidebar'
import { useForestAreas } from '../hooks/useForestAreas'
import {
  fetchForestSatelliteImages,
  fetchSatelliteImageVisualization,
} from '../services/forestAreaService'
import { formatAreaHectares, formatAreaSqKm } from '../utils/geoUtils'

const SENTINEL2_DATASET = 'COPERNICUS/S2_SR_HARMONIZED'

function getUtcDateString(offsetDays = 0) {
  const now = new Date()
  const utc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays)
  )
  return utc.toISOString().slice(0, 10)
}

function getDefaultDateRange() {
  return {
    startDate: getUtcDateString(-90),
    endDate: getUtcDateString(0),
  }
}

export default function ForestAnalysisWorkspacePage() {
  const { forestId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeImageId = searchParams.get('image') || null

  const viewerSectionRef = useRef(null)
  const observationsSectionRef = useRef(null)

  const {
    registeredForests,
    isLoading: isLoadingForests,
    loadError: forestsLoadError,
    syncForestAreas,
  } = useForestAreas()

  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [copiedUuid, setCopiedUuid] = useState(false)

  const initialDates = useMemo(() => getDefaultDateRange(), [])
  const [draftStartDate, setDraftStartDate] = useState(initialDates.startDate)
  const [draftEndDate, setDraftEndDate] = useState(initialDates.endDate)
  const [dateValidationError, setDateValidationError] = useState(null)

  const [appliedFilter, setAppliedFilter] = useState({
    startDate: initialDates.startDate,
    endDate: initialDates.endDate,
  })
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [refreshNonce, setRefreshNonce] = useState(0)

  const [satelliteData, setSatelliteData] = useState(null)
  const [isLoadingImages, setIsLoadingImages] = useState(true)
  const [imagesError, setImagesError] = useState(null)

  const [selectedImageRecord, setSelectedImageRecord] = useState(null)
  const [vizState, setVizState] = useState({
    key: null,
    data: null,
    error: null,
  })
  const [visualizationNonce, setVisualizationNonce] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    syncForestAreas(controller.signal)
    return () => controller.abort()
  }, [syncForestAreas])

  useEffect(() => {
    if (!copiedUuid) return undefined
    const timer = window.setTimeout(() => setCopiedUuid(false), 1800)
    return () => window.clearTimeout(timer)
  }, [copiedUuid])

  const selectedForest = useMemo(() => {
    const fromStore = registeredForests.find((item) => item.id === forestId)
    if (fromStore) return fromStore
    const fromRoute = location.state?.forest
    if (fromRoute?.id === forestId) return fromRoute
    return null
  }, [forestId, location.state, registeredForests])

  const selectedForestId = selectedForest?.id || null
  const currentVizKey =
    selectedForestId && activeImageId
      ? `${selectedForestId}:${activeImageId}:${visualizationNonce}`
      : null
  const isLoadingVisualization = Boolean(
    currentVizKey && vizState.key !== currentVizKey
  )
  const visualizationData =
    vizState.key === currentVizKey ? vizState.data : null
  const visualizationError =
    vizState.key === currentVizKey ? vizState.error : null

  useEffect(() => {
    if (!selectedForestId) return undefined

    const controller = new AbortController()

    fetchForestSatelliteImages(selectedForestId, {
      startDate: appliedFilter.startDate,
      endDate: appliedFilter.endDate,
      page,
      pageSize,
      signal: controller.signal,
    })
      .then((response) => {
        if (!controller.signal.aborted) {
          setSatelliteData(response)
          setImagesError(null)
        }
      })
      .catch((err) => {
        if (
          controller.signal.aborted ||
          err?.name === 'CanceledError' ||
          err?.code === 'ERR_CANCELED' ||
          err?.name === 'AbortError'
        ) {
          return
        }
        setImagesError(
          err?.message ||
            'Unable to retrieve Sentinel-2 satellite observations from the server.'
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingImages(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [
    appliedFilter.endDate,
    appliedFilter.startDate,
    page,
    pageSize,
    refreshNonce,
    selectedForestId,
  ])

  const handleCopyForestUuid = useCallback(async () => {
    if (!selectedForestId) return
    try {
      await navigator.clipboard.writeText(selectedForestId)
      setCopiedUuid(true)
    } catch {
      setCopiedUuid(false)
    }
  }, [selectedForestId])

  const handleSwitchForest = useCallback(
    (nextForestId) => {
      if (!nextForestId || nextForestId === forestId) return
      const nextRecord = registeredForests.find((item) => item.id === nextForestId)
      setPage(1)
      setSatelliteData(null)
      setImagesError(null)
      setIsLoadingImages(true)
      setSelectedImageRecord(null)
      navigate(`/analysis/${encodeURIComponent(nextForestId)}`, {
        state: nextRecord ? { forest: nextRecord } : undefined,
      })
    },
    [forestId, navigate, registeredForests]
  )

  // Fetch clipped Sentinel-2 RGB visualization metadata only when an observation is explicitly active
  useEffect(() => {
    if (!selectedForestId || !activeImageId || !currentVizKey) return undefined

    const controller = new AbortController()

    fetchSatelliteImageVisualization(selectedForestId, activeImageId, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!controller.signal.aborted) {
          setVizState({
            key: currentVizKey,
            data: response,
            error: null,
          })
        }
      })
      .catch((err) => {
        if (
          controller.signal.aborted ||
          err?.name === 'CanceledError' ||
          err?.code === 'ERR_CANCELED' ||
          err?.name === 'AbortError'
        ) {
          return
        }
        setVizState({
          key: currentVizKey,
          data: null,
          error:
            err?.message ||
            'Unable to prepare Sentinel-2 visualization from Google Earth Engine.',
        })
      })

    return () => {
      controller.abort()
    }
  }, [activeImageId, currentVizKey, selectedForestId])

  const handleSelectObservation = useCallback(
    (image) => {
      if (!image?.image_id) return
      setSelectedImageRecord(image)
      if (image.image_id === activeImageId) {
        if (visualizationError) {
          setVisualizationNonce((prev) => prev + 1)
        }
      } else {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev)
            next.set('image', image.image_id)
            return next
          },
          { replace: false }
        )
      }
      window.requestAnimationFrame(() => {
        viewerSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        })
      })
    },
    [activeImageId, setSearchParams, visualizationError]
  )

  const handleRetryVisualization = useCallback(() => {
    if (!activeImageId) return
    setVisualizationNonce((prev) => prev + 1)
  }, [activeImageId])

  const handleBackToObservations = useCallback(() => {
    observationsSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
  }, [])

  const handleCloseViewer = useCallback(() => {
    setSelectedImageRecord(null)
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('image')
        return next
      },
      { replace: false }
    )
  }, [setSearchParams])

  const handleApplyDateFilter = useCallback(
    (event) => {
      event.preventDefault()

      if (!draftStartDate || !draftEndDate) {
        setDateValidationError('Both start date and end date are required.')
        return
      }

      const todayUtc = getUtcDateString(0)
      if (draftStartDate > todayUtc || draftEndDate > todayUtc) {
        setDateValidationError(
          'Selected dates cannot extend into the future beyond today.'
        )
        return
      }

      if (draftStartDate >= draftEndDate) {
        setDateValidationError(
          'Start date must be earlier than end date (Earth Engine end date is exclusive).'
        )
        return
      }

      setDateValidationError(null)
      setIsLoadingImages(true)
      setImagesError(null)
      setPage(1)
      setAppliedFilter({
        startDate: draftStartDate,
        endDate: draftEndDate,
      })
      setRefreshNonce((prev) => prev + 1)
    },
    [draftEndDate, draftStartDate]
  )

  const handleResetDateRange = useCallback(() => {
    const defaults = getDefaultDateRange()
    setDraftStartDate(defaults.startDate)
    setDraftEndDate(defaults.endDate)
    setDateValidationError(null)
    setIsLoadingImages(true)
    setImagesError(null)
    setPage(1)
    setAppliedFilter(defaults)
    setRefreshNonce((prev) => prev + 1)
  }, [])

  const handlePageChange = useCallback((nextPage) => {
    if (nextPage < 1) return
    setIsLoadingImages(true)
    setImagesError(null)
    setPage(nextPage)
  }, [])

  const handlePageSizeChange = useCallback((nextSize) => {
    setIsLoadingImages(true)
    setImagesError(null)
    setPage(1)
    setPageSize(nextSize)
  }, [])

  const handleRetryObservations = useCallback(() => {
    setIsLoadingImages(true)
    setImagesError(null)
    setRefreshNonce((prev) => prev + 1)
  }, [])

  const activeRange = satelliteData?.date_range || {
    start_date: appliedFilter.startDate,
    end_date: appliedFilter.endDate,
    end_date_exclusive: true,
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F8FAFC] text-slate-900">
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex flex-col gap-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="mt-0.5 rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div>
              <Link
                to="/analysis"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15612B] transition hover:text-[#114e22]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to Forest Analysis</span>
              </Link>
              <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-[22px]">
                {selectedForest ? selectedForest.name : 'Forest Analysis Workspace'}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {registeredForests.length > 1 && (
              <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                <span className="hidden sm:inline">Forest:</span>
                <select
                  aria-label="Switch registered forest area"
                  value={selectedForest?.id || ''}
                  onChange={(e) => handleSwitchForest(e.target.value)}
                  className="max-w-[230px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#15612B] focus:outline-none"
                >
                  {registeredForests.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {selectedForest && (
              <button
                type="button"
                onClick={handleRetryObservations}
                disabled={isLoadingImages}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoadingImages ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto flex max-w-7xl flex-col gap-5">
            {!selectedForest && isLoadingForests ? (
              <div className="animate-pulse space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="h-5 w-48 rounded bg-slate-200" />
                <div className="h-4 w-72 rounded bg-slate-100" />
                <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-3">
                  <div className="h-16 rounded-xl bg-slate-100" />
                  <div className="h-16 rounded-xl bg-slate-100" />
                  <div className="h-16 rounded-xl bg-slate-100" />
                </div>
              </div>
            ) : !selectedForest ? (
              <div
                role="alert"
                className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-white px-6 py-14 text-center shadow-xs"
              >
                <AlertCircle
                  className="h-8 w-8 text-rose-600"
                  aria-hidden="true"
                />
                <h2 className="mt-3 text-base font-bold text-slate-900">
                  Registered Forest Area Not Found
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                  {forestsLoadError ||
                    `No persisted forest boundary matched ID "${forestId}". It may have been deleted or the URL is invalid.`}
                </p>
                <Link
                  to="/analysis"
                  className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#15612B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#114e22]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Return to Forest Analysis</span>
                </Link>
              </div>
            ) : (
              <>
                {/* Forest Information Summary */}
                <section
                  aria-label="Selected forest information"
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-[#EAF7EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#15612B]">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          <span className="capitalize">
                            {selectedForest.status || 'registered'}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                          <Satellite className="h-3 w-3 text-[#15612B]" aria-hidden="true" />
                          <span>{SENTINEL2_DATASET}</span>
                        </span>
                      </div>
                      <h2 className="mt-2 text-lg font-bold text-slate-900">
                        {selectedForest.name}
                      </h2>
                    </div>

                    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/75 px-3 py-2">
                      <span className="font-mono text-xs text-slate-600">
                        {selectedForest.id}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyForestUuid}
                        aria-label="Copy full forest UUID"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100"
                      >
                        {copiedUuid ? (
                          <>
                            <Check
                              className="h-3 w-3 text-[#15612B]"
                              aria-hidden="true"
                            />
                            <span className="text-[#15612B]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-4 py-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF7EC] text-[#15612B]">
                        <SquareDashed className="h-4.5 w-4.5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-slate-500">
                          Area (Hectares)
                        </p>
                        <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                          {formatAreaHectares(Number(selectedForest.area_hectares))}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-4 py-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-lime-100 text-[#15612B]">
                        <Layers className="h-4.5 w-4.5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-slate-500">
                          Area (Square Kilometres)
                        </p>
                        <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                          {formatAreaSqKm(Number(selectedForest.area_sq_km))}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-4 py-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF7EC] text-[#15612B]">
                        <Calendar className="h-4.5 w-4.5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-slate-500">
                          Total Matching Images
                        </p>
                        <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                          {isLoadingImages && satelliteData === null
                            ? '—'
                            : (satelliteData?.total_images ?? 0)}
                        </p>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Satellite Visualization Viewer (shown when an observation is selected) */}
                {activeImageId && (
                  <div ref={viewerSectionRef}>
                    <SatelliteImageViewer
                      forest={selectedForest}
                      selectedImage={
                        (satelliteData?.images || []).find(
                          (item) => item.image_id === activeImageId
                        ) ||
                        (selectedImageRecord?.image_id === activeImageId
                          ? selectedImageRecord
                          : { image_id: activeImageId })
                      }
                      visualization={visualizationData}
                      isLoadingVisualization={isLoadingVisualization}
                      visualizationError={visualizationError}
                      observations={satelliteData?.images || []}
                      onSelectObservation={handleSelectObservation}
                      onRetryVisualization={handleRetryVisualization}
                      onBackToObservations={handleBackToObservations}
                      onCloseViewer={handleCloseViewer}
                    />
                  </div>
                )}

                {/* Satellite Data Section + Date Filter Controls */}
                <section
                  id="satellite-observations-section"
                  ref={observationsSectionRef}
                  aria-label="Available satellite observations"
                  className="space-y-4"
                >
                  <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:flex-row lg:items-end">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Available Satellite Observations
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Sentinel-2 observations available for this registered forest
                        area.
                      </p>
                      <p className="mt-2 inline-flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                        <span className="font-medium text-slate-500">
                          Active Date Range:
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                          {activeRange.start_date} to {activeRange.end_date}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          (end date exclusive)
                        </span>
                      </p>
                    </div>

                    <form
                      onSubmit={handleApplyDateFilter}
                      className="flex flex-wrap items-end gap-2.5"
                    >
                      <div>
                        <label
                          htmlFor="analysis-start-date"
                          className="block text-[11px] font-semibold text-slate-600"
                        >
                          Start Date
                        </label>
                        <input
                          id="analysis-start-date"
                          type="date"
                          value={draftStartDate}
                          max={getUtcDateString(0)}
                          onChange={(e) => {
                            setDraftStartDate(e.target.value)
                            setDateValidationError(null)
                          }}
                          className="mt-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-[#15612B] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="analysis-end-date"
                          className="block text-[11px] font-semibold text-slate-600"
                        >
                          End Date
                        </label>
                        <input
                          id="analysis-end-date"
                          type="date"
                          value={draftEndDate}
                          max={getUtcDateString(0)}
                          onChange={(e) => {
                            setDraftEndDate(e.target.value)
                            setDateValidationError(null)
                          }}
                          className="mt-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-[#15612B] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isLoadingImages}
                        className="rounded-xl bg-[#15612B] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#114e22] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Apply Filter
                      </button>

                      <button
                        type="button"
                        onClick={handleResetDateRange}
                        disabled={isLoadingImages}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Reset
                      </button>
                    </form>
                  </div>

                  {dateValidationError && (
                    <div
                      role="alert"
                      className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700"
                    >
                      <AlertCircle
                        className="h-4 w-4 shrink-0 text-rose-600"
                        aria-hidden="true"
                      />
                      <span>{dateValidationError}</span>
                    </div>
                  )}

                  <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200/80 bg-[#EAF7EC]/60 px-4 py-2.5 text-xs text-[#15612B]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <p>
                      <span className="font-semibold">Scene Cloudiness</span>{' '}
                      reports Sentinel-2 tile-level{' '}
                      <code className="font-mono">CLOUDY_PIXEL_PERCENTAGE</code>{' '}
                      across the full satellite scene rather than cloud cover
                      calculated exclusively within this forest polygon.
                    </p>
                  </div>

                  <SatelliteObservationsTable
                    data={satelliteData}
                    isLoading={isLoadingImages}
                    error={imagesError}
                    page={page}
                    pageSize={pageSize}
                    activeImageId={activeImageId}
                    loadingImageId={isLoadingVisualization ? activeImageId : null}
                    onSelectImage={handleSelectObservation}
                    onPageChange={handlePageChange}
                    onPageSizeChange={handlePageSizeChange}
                    onRetry={handleRetryObservations}
                    onResetDateRange={handleResetDateRange}
                  />
                </section>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}

import {
  AlertTriangle,
  ArrowRight,
  BarChart2,
  CheckCircle2,
  MapPin,
  Menu,
  RefreshCw,
  Search,
  Trees,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Sidebar from '../components/layout/Sidebar'
import { useForestAreas } from '../hooks/useForestAreas'
import { formatAreaHectares, formatAreaSqKm } from '../utils/geoUtils'

function shortenUuid(uuid) {
  if (!uuid || uuid.length <= 14) return uuid || '—'
  return `${uuid.slice(0, 8)}...${uuid.slice(-4)}`
}

function AnalysisCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <div className="h-5 w-40 rounded-md bg-slate-200" />
          <div className="h-3.5 w-24 rounded-md bg-slate-100" />
        </div>
        <div className="h-6 w-20 rounded-full bg-slate-100" />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
        <div className="space-y-1.5">
          <div className="h-3 w-16 rounded bg-slate-100" />
          <div className="h-4 w-24 rounded bg-slate-200" />
        </div>
        <div className="space-y-1.5">
          <div className="h-3 w-16 rounded bg-slate-100" />
          <div className="h-4 w-20 rounded bg-slate-200" />
        </div>
      </div>
      <div className="mt-5 h-9 w-full rounded-xl bg-slate-100" />
    </div>
  )
}

export default function AnalysisPage() {
  const navigate = useNavigate()
  const {
    registeredForests: records,
    isLoading,
    loadError: error,
    refreshForestAreas,
    syncForestAreas,
  } = useForestAreas()

  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    syncForestAreas(controller.signal)
    return () => controller.abort()
  }, [syncForestAreas])

  const handleRefresh = useCallback(() => {
    refreshForestAreas().catch(() => {})
  }, [refreshForestAreas])

  const filteredRecords = useMemo(() => {
    const trimmed = searchQuery.trim().toLowerCase()
    if (!trimmed) return records
    return records.filter((item) =>
      (item?.name || '').toLowerCase().includes(trimmed)
    )
  }, [records, searchQuery])

  const handleSelectForest = useCallback(
    (record) => {
      if (!record?.id) return
      navigate(`/analysis/${encodeURIComponent(record.id)}`, {
        state: { forest: record },
      })
    },
    [navigate]
  )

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
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-[22px]">
                Forest Analysis
              </h1>
              <p className="mt-0.5 text-sm text-slate-500">
                Select a registered forest area to explore available satellite
                observations and monitoring data.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search registered forests..."
                aria-label="Search registered forests for analysis"
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#15612B] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search query"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto flex max-w-7xl flex-col gap-5">
            {error && (
              <div
                role="alert"
                className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-600"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold">
                      Failed to load registered forest areas
                    </p>
                    <p className="mt-0.5 text-xs text-rose-700">{error}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 sm:self-center"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            {isLoading && records.length === 0 ? (
              <div
                aria-label="Loading registered forest areas"
                className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
              >
                <AnalysisCardSkeleton />
                <AnalysisCardSkeleton />
                <AnalysisCardSkeleton />
              </div>
            ) : !isLoading && !error && records.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-xs">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAF7EC] text-[#15612B]">
                  <Trees className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-base font-bold text-slate-900">
                  No Forest Areas Registered Yet
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                  Register a forest boundary on the Live Map before querying
                  Sentinel-2 satellite observations.
                </p>
                <Link
                  to="/"
                  className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#15612B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#114e22]"
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Go to Live Map</span>
                </Link>
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center shadow-xs">
                <Search className="h-7 w-7 text-slate-300" aria-hidden="true" />
                <h2 className="mt-3 text-sm font-bold text-slate-900">
                  No matching forest areas
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  No registered forest names matched &ldquo;{searchQuery.trim()}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="mt-4 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                  <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Registered Forests ({filteredRecords.length}
                    {searchQuery.trim() ? ` of ${records.length}` : ''})
                  </p>
                  <p className="text-xs text-slate-400">
                    Dataset ready: Sentinel-2 SR Harmonized
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filteredRecords.map((record) => (
                    <article
                      key={record.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-emerald-300"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h2 className="truncate text-base font-bold text-slate-900">
                              {record.name}
                            </h2>
                            <p
                              title={record.id}
                              className="mt-1 font-mono text-xs text-slate-500"
                            >
                              {shortenUuid(record.id)}
                            </p>
                          </div>

                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-[#EAF7EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#15612B]">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            <span className="capitalize">
                              {record.status || 'registered'}
                            </span>
                          </span>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3.5">
                          <div>
                            <p className="text-[11px] font-medium text-slate-400">
                              Area (Hectares)
                            </p>
                            <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                              {formatAreaHectares(Number(record.area_hectares))}
                            </p>
                          </div>

                          <div>
                            <p className="text-[11px] font-medium text-slate-400">
                              Area (km²)
                            </p>
                            <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                              {formatAreaSqKm(Number(record.area_sq_km))}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-5 border-t border-slate-100 pt-3.5">
                        <button
                          type="button"
                          onClick={() => handleSelectForest(record)}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#15612B] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#114e22] focus:ring-2 focus:ring-emerald-500/40 focus:outline-none"
                        >
                          <BarChart2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>View Analysis</span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}

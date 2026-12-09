import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Layers,
  Loader2,
  MapPin,
  Menu,
  Pentagon,
  RefreshCw,
  Search,
  SquareDashed,
  Trash2,
  Trees,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import DeleteForestModal from '../components/forest/DeleteForestModal'
import RegisteredAreaDetailPanel from '../components/forest/RegisteredAreaDetailPanel'
import Sidebar from '../components/layout/Sidebar'
import { useForestAreas } from '../hooks/useForestAreas'
import { formatAreaHectares, formatAreaSqKm } from '../utils/geoUtils'

function shortenUuid(uuid) {
  if (!uuid || uuid.length <= 14) return uuid || '—'
  return `${uuid.slice(0, 8)}...${uuid.slice(-4)}`
}

function formatRegistrationDate(isoValue) {
  if (!isoValue) return '—'
  const date = new Date(isoValue)
  if (Number.isNaN(date.getTime())) return String(isoValue)
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
  }).format(date)
}

export default function RegisteredAreasPage() {
  const navigate = useNavigate()
  const {
    registeredForests: records,
    isLoading,
    loadError: error,
    deletingIds,
    refreshForestAreas,
    removeRegisteredForest,
  } = useForestAreas()

  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedRecordId, setSelectedRecordId] = useState(null)
  const [copiedUuid, setCopiedUuid] = useState(null)

  const [pendingDeleteRecord, setPendingDeleteRecord] = useState(null)
  const [deleteError, setDeleteError] = useState(null)
  const [deleteSuccessMessage, setDeleteSuccessMessage] = useState(null)

  const handleRefresh = useCallback(() => {
    refreshForestAreas().catch(() => {})
  }, [refreshForestAreas])

  useEffect(() => {
    if (!copiedUuid) return
    const timer = window.setTimeout(() => setCopiedUuid(null), 1800)
    return () => window.clearTimeout(timer)
  }, [copiedUuid])

  useEffect(() => {
    if (!deleteSuccessMessage) return
    const timer = window.setTimeout(() => setDeleteSuccessMessage(null), 5000)
    return () => window.clearTimeout(timer)
  }, [deleteSuccessMessage])

  const summary = useMemo(() => {
    const combinedHectares = records.reduce(
      (sum, item) => sum + (Number(item?.area_hectares) || 0),
      0
    )
    const activeRegisteredCount = records.filter(
      (item) => (item?.status || 'registered').toLowerCase() === 'registered'
    ).length

    return {
      combinedHectares,
      activeRegisteredCount,
    }
  }, [records])

  const filteredRecords = useMemo(() => {
    const trimmed = searchQuery.trim().toLowerCase()
    if (!trimmed) return records
    return records.filter((item) =>
      (item?.name || '').toLowerCase().includes(trimmed)
    )
  }, [records, searchQuery])

  const selectedRecord = useMemo(
    () => records.find((item) => item.id === selectedRecordId) || null,
    [records, selectedRecordId]
  )

  const handleCopyUuid = useCallback(async (event, uuid) => {
    event.stopPropagation()
    try {
      await navigator.clipboard.writeText(uuid)
      setCopiedUuid(uuid)
    } catch {
      setCopiedUuid(null)
    }
  }, [])

  const handleViewOnMap = useCallback(
    (record) => {
      if (!record?.id) return
      navigate('/', {
        state: { focusForestId: record.id },
      })
    },
    [navigate]
  )

  const handleRequestDelete = useCallback((record) => {
    setDeleteError(null)
    setPendingDeleteRecord(record)
  }, [])

  const handleCancelDelete = useCallback(() => {
    if (pendingDeleteRecord && deletingIds.has(pendingDeleteRecord.id)) {
      return
    }
    setPendingDeleteRecord(null)
    setDeleteError(null)
  }, [deletingIds, pendingDeleteRecord])

  const handleConfirmDelete = useCallback(async () => {
    if (!pendingDeleteRecord?.id || deletingIds.has(pendingDeleteRecord.id)) {
      return
    }

    const target = pendingDeleteRecord
    setDeleteError(null)

    try {
      await removeRegisteredForest(target.id)
      setPendingDeleteRecord(null)
      setSelectedRecordId((prev) => (prev === target.id ? null : prev))
      setDeleteSuccessMessage(
        `Forest area "${target.name}" was permanently deleted.`
      )
    } catch (err) {
      setDeleteError(
        err?.response?.data?.detail ||
          err?.message ||
          'Failed to delete forest area from the database. Please try again.'
      )
    }
  }, [deletingIds, pendingDeleteRecord, removeRegisteredForest])

  const isPendingTargetDeleting = Boolean(
    pendingDeleteRecord && deletingIds.has(pendingDeleteRecord.id)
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
                Registered Areas
              </h1>
              <p className="mt-0.5 text-sm text-slate-500">
                View and manage your registered forest boundaries.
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
                placeholder="Search by forest name..."
                aria-label="Search registered forest areas by name"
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
            {/* Database-derived summary cards */}
            <section
              aria-label="Registered forest area summary"
              className="grid grid-cols-1 gap-4 sm:grid-cols-2"
            >
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    Combined Registered Area
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-lime-100 text-[#15612B]">
                    <SquareDashed className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-2.5 text-2xl font-bold text-slate-900 tabular-nums">
                  {formatAreaHectares(summary.combinedHectares)}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {formatAreaSqKm(summary.combinedHectares / 100)} total coverage
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    Registered Areas
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EAF7EC] text-[#15612B]">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-2.5 text-2xl font-bold text-slate-900 tabular-nums">
                  {summary.activeRegisteredCount}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Active registered boundary records
                </p>
              </div>
            </section>

            {/* Deletion success feedback */}
            {deleteSuccessMessage && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-[#EAF7EC] px-4 py-3 text-sm text-[#15612B]"
              >
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                  <p className="text-xs font-semibold sm:text-sm">
                    {deleteSuccessMessage}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteSuccessMessage(null)}
                  aria-label="Dismiss notification"
                  className="rounded-lg p-1 text-[#15612B]/70 transition hover:bg-emerald-200/50 hover:text-[#15612B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* API Error banner (preserves already loaded records) */}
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
                    <p className="font-semibold">Failed to load registered forest areas</p>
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

            {/* Main content area: record list + details panel */}
            <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
              <div
                className={
                  selectedRecord ? 'xl:col-span-7 2xl:col-span-8' : 'xl:col-span-12'
                }
              >
                {isLoading && records.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-center shadow-xs">
                    <Loader2
                      className="h-7 w-7 animate-spin text-[#15612B]"
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-sm font-semibold text-slate-800">
                      Loading registered forest areas...
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Retrieving persisted boundaries from PostGIS
                    </p>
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
                      Draw a forest polygon on the Live Map and complete registration to
                      store it permanently in the database.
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
                  <div className="space-y-3">
                    <div className="flex items-center justify-between px-0.5">
                      <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Forest Boundaries ({filteredRecords.length}
                        {searchQuery.trim() ? ` of ${records.length}` : ''})
                      </p>
                      <p className="text-xs text-slate-400">
                        Select a record to inspect full boundary details
                      </p>
                    </div>

                    <div
                      className={`grid grid-cols-1 gap-3.5 ${
                        selectedRecord ? 'md:grid-cols-1' : 'md:grid-cols-2'
                      }`}
                    >
                      {filteredRecords.map((record) => {
                        const isSelected = selectedRecordId === record.id
                        const isCopied = copiedUuid === record.id
                        const isRecordDeleting = deletingIds.has(record.id)

                        return (
                          <article
                            key={record.id}
                            className={`rounded-2xl border bg-white p-4 shadow-xs transition ${
                              isSelected
                                ? 'border-[#15612B] ring-2 ring-emerald-500/20'
                                : 'border-slate-200 hover:border-emerald-300'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedRecordId(record.id)}
                              aria-pressed={isSelected}
                              className="w-full text-left focus:outline-none"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <h2 className="truncate text-base font-bold text-slate-900">
                                    {record.name}
                                  </h2>
                                  <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                                    <span className="font-mono text-slate-600">
                                      {shortenUuid(record.id)}
                                    </span>
                                  </div>
                                </div>

                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-[#EAF7EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#15612B]">
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                  <span className="capitalize">
                                    {record.status || 'registered'}
                                  </span>
                                </span>
                              </div>

                              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-4">
                                <div>
                                  <p className="text-[11px] font-medium text-slate-400">
                                    Area (ha)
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

                                <div>
                                  <p className="flex items-center gap-1 text-[11px] font-medium text-slate-400">
                                    <Pentagon className="h-3 w-3" aria-hidden="true" />
                                    <span>Vertices</span>
                                  </p>
                                  <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                                    {record.vertex_count}
                                  </p>
                                </div>

                                <div>
                                  <p className="flex items-center gap-1 text-[11px] font-medium text-slate-400">
                                    <Calendar className="h-3 w-3" aria-hidden="true" />
                                    <span>Registered</span>
                                  </p>
                                  <p className="mt-0.5 text-xs font-semibold text-slate-700">
                                    {formatRegistrationDate(record.created_at)}
                                  </p>
                                </div>
                              </div>
                            </button>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                              <button
                                type="button"
                                onClick={(e) => handleCopyUuid(e, record.id)}
                                aria-label={`Copy full UUID for ${record.name}`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                              >
                                {isCopied ? (
                                  <>
                                    <Check
                                      className="h-3.5 w-3.5 text-[#15612B]"
                                      aria-hidden="true"
                                    />
                                    <span className="text-[#15612B]">UUID Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Copy UUID</span>
                                  </>
                                )}
                              </button>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedRecordId(record.id)}
                                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#15612B] transition hover:bg-[#EAF7EC]"
                                >
                                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Details</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleViewOnMap(record)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#15612B] px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-[#114e22]"
                                >
                                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>View on Map</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRequestDelete(record)}
                                  disabled={isRecordDeleting}
                                  aria-label={`Delete ${record.name}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/75 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:border-rose-300 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            </div>
                          </article>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

              {selectedRecord && (
                <div className="xl:col-span-5 2xl:col-span-4">
                  <RegisteredAreaDetailPanel
                    record={selectedRecord}
                    onClose={() => setSelectedRecordId(null)}
                    onViewOnMap={handleViewOnMap}
                  />
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      <DeleteForestModal
        targetForest={pendingDeleteRecord}
        isDeleting={isPendingTargetDeleting}
        errorMessage={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={handleCancelDelete}
      />
    </div>
  )
}

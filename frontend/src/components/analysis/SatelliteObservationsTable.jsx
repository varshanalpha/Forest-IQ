import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Copy,
  Eye,
  Loader2,
  RefreshCw,
  Satellite,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

function formatAcquisitionDate(isoDate) {
  if (!isoDate) return 'Not available'
  const parts = isoDate.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(dt)
}

function shortenIdentifier(value, prefixLen = 14, suffixLen = 8) {
  if (!value) return 'Not available'
  if (value.length <= prefixLen + suffixLen + 3) return value
  return `${value.slice(0, prefixLen)}...${value.slice(-suffixLen)}`
}

function formatCloudPercentage(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return null
  }
  return Number(value).toFixed(1)
}

function getCloudIndicatorStyle(pct) {
  if (pct === null) {
    return {
      badge: 'border-slate-200 bg-slate-50 text-slate-500',
      dot: 'bg-slate-400',
      label: 'Not available',
    }
  }
  const num = Number(pct)
  if (num < 15) {
    return {
      badge: 'border-emerald-200 bg-[#EAF7EC] text-[#15612B]',
      dot: 'bg-emerald-500',
      label: `${num.toFixed(1)}%`,
    }
  }
  if (num < 40) {
    return {
      badge: 'border-amber-200 bg-amber-50 text-amber-800',
      dot: 'bg-amber-500',
      label: `${num.toFixed(1)}%`,
    }
  }
  return {
    badge: 'border-slate-200 bg-slate-100 text-slate-700',
    dot: 'bg-slate-500',
    label: `${num.toFixed(1)}%`,
  }
}

function TableSkeletonRows() {
  return (
    <tbody className="divide-y divide-slate-100 bg-white">
      {[1, 2, 3, 4, 5].map((idx) => (
        <tr key={idx} className="animate-pulse">
          <td className="px-4 py-3.5">
            <div className="h-4 w-24 rounded bg-slate-200" />
            <div className="mt-1.5 h-3 w-16 rounded bg-slate-100" />
          </td>
          <td className="px-4 py-3.5">
            <div className="h-4 w-24 rounded bg-slate-200" />
          </td>
          <td className="px-4 py-3.5">
            <div className="h-6 w-16 rounded-full bg-slate-100" />
          </td>
          <td className="px-4 py-3.5">
            <div className="h-4 w-14 rounded bg-slate-200" />
          </td>
          <td className="px-4 py-3.5">
            <div className="h-4 w-36 rounded bg-slate-100" />
          </td>
          <td className="px-4 py-3.5">
            <div className="h-4 w-40 rounded bg-slate-100" />
          </td>
          <td className="px-4 py-3.5 text-right">
            <div className="ml-auto h-7 w-32 rounded-lg bg-slate-200" />
          </td>
        </tr>
      ))}
    </tbody>
  )
}

export default function SatelliteObservationsTable({
  data,
  isLoading,
  error,
  page,
  pageSize,
  activeImageId,
  loadingImageId,
  onSelectImage,
  onPageChange,
  onPageSizeChange,
  onRetry,
  onResetDateRange,
}) {
  const [copiedKey, setCopiedKey] = useState(null)

  useEffect(() => {
    if (!copiedKey) return undefined
    const timer = window.setTimeout(() => setCopiedKey(null), 1800)
    return () => window.clearTimeout(timer)
  }, [copiedKey])

  const handleCopyValue = useCallback(async (key, rawValue) => {
    if (!rawValue) return
    try {
      await navigator.clipboard.writeText(rawValue)
      setCopiedKey(key)
    } catch {
      setCopiedKey(null)
    }
  }, [])

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle
            className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-600"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">
              Unable to load Sentinel-2 observations
            </p>
            <p className="mt-0.5 text-xs text-rose-700">{error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 sm:self-center"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Retry</span>
        </button>
      </div>
    )
  }

  const images = data?.images || []
  const totalImages = data?.total_images ?? 0
  const totalPages = data?.total_pages ?? 0
  const currentPage = data?.page ?? page
  const activePageSize = data?.page_size ?? pageSize
  const hasNext = Boolean(data?.has_next)
  const hasPrevious = Boolean(data?.has_previous)

  const rangeStart =
    totalImages === 0 ? 0 : (currentPage - 1) * activePageSize + 1
  const rangeEnd =
    totalImages === 0 ? 0 : Math.min(rangeStart + images.length - 1, totalImages)

  if (!isLoading && data && totalImages === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center shadow-xs">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAF7EC] text-[#15612B]">
          <Satellite className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="mt-4 text-base font-bold text-slate-900">
          No Matching Satellite Observations
        </h3>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
          {data.message ||
            'No matching Sentinel-2 observations were found for this registered forest boundary in the selected date range.'}
        </p>
        {onResetDateRange && (
          <button
            type="button"
            onClick={onResetDateRange}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset to Default 90 Days</span>
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50/90 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            <tr>
              <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                Acquisition Date
              </th>
              <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                Satellite
              </th>
              <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                <span className="inline-flex items-center gap-1">
                  <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Scene Cloudiness</span>
                </span>
              </th>
              <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                MGRS Tile
              </th>
              <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                Image ID
              </th>
              <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                Product ID
              </th>
              <th scope="col" className="px-4 py-3.5 text-right whitespace-nowrap">
                Action
              </th>
            </tr>
          </thead>

          {isLoading ? (
            <TableSkeletonRows />
          ) : (
            <tbody className="divide-y divide-slate-100 bg-white">
              {images.map((image) => {
                const cloudPctFormatted = formatCloudPercentage(
                  image.cloud_percentage
                )
                const cloudStyle = getCloudIndicatorStyle(cloudPctFormatted)
                const imageCopyKey = `img:${image.image_id}`
                const productCopyKey = `prod:${image.image_id}`
                const isSelectedRow = activeImageId === image.image_id
                const isLoadingRow = loadingImageId === image.image_id

                return (
                  <tr
                    key={image.image_id}
                    className={`transition ${
                      isSelectedRow
                        ? 'bg-[#EAF7EC]/65 hover:bg-[#EAF7EC]/80'
                        : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <p className="text-sm font-semibold text-slate-900">
                        {formatAcquisitionDate(image.acquisition_date)}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {image.acquisition_date}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="text-xs font-semibold text-slate-800">
                        {image.spacecraft_name || 'Not available'}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        title="Scene-level CLOUDY_PIXEL_PERCENTAGE (not polygon-specific)"
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${cloudStyle.badge}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${cloudStyle.dot}`}
                          aria-hidden="true"
                        />
                        <span>{cloudStyle.label}</span>
                      </span>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {image.mgrs_tile ? (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                          {image.mgrs_tile}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Not available
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span
                          title={image.image_id}
                          className="font-mono text-xs text-slate-700"
                        >
                          {shortenIdentifier(image.image_id)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyValue(imageCopyKey, image.image_id)
                          }
                          aria-label={`Copy full Image ID ${image.image_id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100"
                        >
                          {copiedKey === imageCopyKey ? (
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
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {image.product_id ? (
                        <div className="flex items-center gap-1.5">
                          <span
                            title={image.product_id}
                            className="font-mono text-xs text-slate-600"
                          >
                            {shortenIdentifier(image.product_id, 16, 10)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyValue(productCopyKey, image.product_id)
                            }
                            aria-label={`Copy full Product ID ${image.product_id}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100"
                          >
                            {copiedKey === productCopyKey ? (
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
                      ) : (
                        <span className="text-xs text-slate-400">
                          Not available
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectImage?.(image)}
                        disabled={isLoadingRow}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-70 ${
                          isSelectedRow
                            ? 'border border-[#15612B] bg-[#EAF7EC] text-[#15612B]'
                            : 'bg-[#15612B] text-white shadow-xs hover:bg-[#114e22]'
                        }`}
                      >
                        {isLoadingRow ? (
                          <>
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                            <span>Loading...</span>
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {isSelectedRow ? 'Viewing Image' : 'View Satellite Image'}
                            </span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          )}
        </table>
      </div>

      {/* Pagination Footer */}
      {totalImages > 0 && (
        <div className="flex flex-col justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-4 py-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="tabular-nums">
              Showing <span className="font-semibold text-slate-900">{rangeStart}</span>
              –<span className="font-semibold text-slate-900">{rangeEnd}</span> of{' '}
              <span className="font-semibold text-slate-900">{totalImages}</span>{' '}
              observations
            </span>

            <label className="inline-flex items-center gap-1.5">
              <span className="text-slate-500">Rows:</span>
              <select
                value={pageSize}
                disabled={isLoading}
                onChange={(e) => onPageSizeChange(Number(e.target.value))}
                aria-label="Rows per page"
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-[#15612B] focus:outline-none disabled:opacity-60"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <span className="mr-1 text-xs font-medium text-slate-500 tabular-nums">
              Page {currentPage} of {totalPages}
            </span>

            <button
              type="button"
              onClick={() => onPageChange(currentPage - 1)}
              disabled={!hasPrevious || isLoading}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Previous</span>
            </button>

            <button
              type="button"
              onClick={() => onPageChange(currentPage + 1)}
              disabled={!hasNext || isLoading}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

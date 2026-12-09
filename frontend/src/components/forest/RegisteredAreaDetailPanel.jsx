import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crosshair,
  FileText,
  Layers,
  MapPin,
  Pentagon,
  SquareDashed,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  formatAreaHectares,
  formatAreaSqKm,
  formatCentroidCoordinates,
} from '../../utils/geoUtils'
import GeoJSONViewer from './GeoJSONViewer'

function formatTimestamp(isoValue) {
  if (!isoValue) return '—'
  const date = new Date(isoValue)
  if (Number.isNaN(date.getTime())) return String(isoValue)
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export default function RegisteredAreaDetailPanel({
  record,
  onClose,
  onViewOnMap,
}) {
  const [copiedId, setCopiedId] = useState(null)

  useEffect(() => {
    if (!copiedId) return
    const timer = window.setTimeout(() => setCopiedId(null), 1800)
    return () => window.clearTimeout(timer)
  }, [copiedId])

  if (!record) return null

  const isIdCopied = copiedId === record.id
  const centroid = record.centroid
    ? {
        lat: Number(record.centroid.latitude),
        lng: Number(record.centroid.longitude),
      }
    : null

  const handleCopyUuid = async () => {
    try {
      await navigator.clipboard.writeText(record.id)
      setCopiedId(record.id)
    } catch {
      setCopiedId(null)
    }
  }

  return (
    <aside
      aria-label={`Details for ${record.name}`}
      className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-[#EAF7EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#15612B]">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              <span className="capitalize">{record.status || 'registered'}</span>
            </span>
          </div>
          <h2 className="mt-2 break-words text-lg font-bold tracking-tight text-slate-900">
            {record.name}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close forest area details"
          className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            Database UUID
          </span>
          <button
            type="button"
            onClick={handleCopyUuid}
            aria-label="Copy full UUID"
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100"
          >
            {isIdCopied ? (
              <>
                <Check className="h-3 w-3 text-[#15612B]" aria-hidden="true" />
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
        <p className="mt-1 break-all font-mono text-xs text-slate-700">
          {record.id}
        </p>
      </div>

      <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/40 px-3.5 py-3">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Description</span>
        </div>
        <p className="mt-1 text-sm leading-relaxed text-slate-700">
          {record.description?.trim()
            ? record.description
            : 'No description provided for this forest boundary.'}
        </p>
      </div>

      <div className="mt-2 divide-y divide-slate-100">
        <div className="flex items-center gap-3.5 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF7EC] text-[#15612B]">
            <SquareDashed className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Area (Hectares)</p>
            <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
              {formatAreaHectares(Number(record.area_hectares))}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-600 ring-1 ring-slate-200/70">
            <Layers className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">
              Area (Square Kilometres)
            </p>
            <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
              {formatAreaSqKm(Number(record.area_sq_km))}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-600 ring-1 ring-slate-200/70">
            <Pentagon className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Vertex Count</p>
            <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
              {record.vertex_count}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-600 ring-1 ring-slate-200/70">
            <Crosshair className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">
              Centroid (Lat, Lon)
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
              {formatCentroidCoordinates(centroid)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-600 ring-1 ring-slate-200/70">
            <Calendar className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Created At</p>
            <p className="mt-0.5 text-xs font-semibold text-slate-800">
              {formatTimestamp(record.created_at)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-600 ring-1 ring-slate-200/70">
            <Clock className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Updated At</p>
            <p className="mt-0.5 text-xs font-semibold text-slate-800">
              {formatTimestamp(record.updated_at)}
            </p>
          </div>
        </div>
      </div>

      {record.boundary && <GeoJSONViewer feature={record.boundary} />}

      <div className="mt-4 border-t border-slate-100 pt-4">
        <button
          type="button"
          onClick={() => onViewOnMap?.(record)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#15612B] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#114e22] focus:ring-2 focus:ring-emerald-500/40 focus:outline-none"
        >
          <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>View on Map</span>
        </button>
      </div>
    </aside>
  )
}

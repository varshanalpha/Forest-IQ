import { Check, ChevronDown, Code2, Copy } from 'lucide-react'
import { useState } from 'react'
import { formatGeoJsonString } from '../../utils/geoJsonUtils'

export default function GeoJSONViewer({ feature }) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [copied, setCopied] = useState(false)

  const geoJsonString = formatGeoJsonString(feature)

  const handleCopy = async () => {
    if (!geoJsonString) return

    try {
      await navigator.clipboard.writeText(geoJsonString)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Fallback for non-HTTPS contexts if needed
      const textarea = document.createElement('textarea')
      textarea.value = geoJsonString
      textarea.setAttribute('readonly', '')
      textarea.style.position = 'absolute'
      textarea.style.left = '-9999px'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  return (
    <div className="mt-4">
      <div className="flex items-stretch gap-2">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          aria-controls="geojson-details-panel"
          className="flex flex-1 items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-sm font-medium text-slate-800 transition hover:bg-slate-100/80"
        >
          <span className="flex items-center gap-2">
            <Code2 className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <span>GeoJSON Details</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 text-slate-500 transition-transform duration-150 ${
              isExpanded ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy GeoJSON to clipboard"
          title={copied ? 'Copied!' : 'Copy GeoJSON'}
          className={`inline-flex w-10 shrink-0 items-center justify-center rounded-xl border transition ${
            copied
              ? 'border-emerald-300 bg-[#EAF7EC] text-[#15612B]'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          {copied ? (
            <Check className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Copy className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {isExpanded && (
        <div
          id="geojson-details-panel"
          className="mt-2.5 overflow-hidden rounded-xl border border-slate-200 bg-slate-950"
        >
          <div className="flex items-center justify-between border-b border-slate-800 px-3 py-1.5 text-[11px] font-medium text-slate-400">
            <span>GeoJSON Feature ([lon, lat])</span>
            {copied && <span className="text-emerald-400">Copied to clipboard</span>}
          </div>
          <pre className="max-h-56 overflow-auto p-3 text-[11px] leading-relaxed font-mono text-emerald-300">
            {geoJsonString}
          </pre>
        </div>
      )}
    </div>
  )
}

import { CheckCircle2, CircleDashed, Menu, PanelRight } from 'lucide-react'
import LocationSearch from '../map/LocationSearch'

export default function Header({
  selectedPolygon,
  polygonCount,
  isInfoPanelOpen,
  onToggleSidebar,
  onToggleInfoPanel,
  onSelectLocation,
}) {
  return (
    <header className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label="Open navigation menu"
            className="mt-0.5 rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 lg:hidden"
          >
            <Menu className="h-4.5 w-4.5" />
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Forest Area Selection
              </h1>

              {selectedPolygon ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-[#EAF7EC] px-2.5 py-0.5 text-xs font-medium text-[#15612B]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Selected: <span className="font-mono">{selectedPolygon.id}</span>
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-500">
                  <CircleDashed className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {polygonCount > 0
                      ? `${polygonCount} area${polygonCount > 1 ? 's' : ''} • None selected`
                      : 'No boundary selected'}
                  </span>
                </span>
              )}
            </div>

            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              Select and define forest boundaries for monitoring.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <LocationSearch onSelectLocation={onSelectLocation} />

          <button
            type="button"
            onClick={onToggleInfoPanel}
            aria-label={isInfoPanelOpen ? 'Hide forest info panel' : 'Show forest info panel'}
            aria-pressed={isInfoPanelOpen}
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition xl:hidden ${
              isInfoPanelOpen
                ? 'border-emerald-300 bg-[#EAF7EC] text-[#15612B]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <PanelRight className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Details</span>
          </button>
        </div>
      </div>
    </header>
  )
}

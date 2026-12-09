import { Layers } from 'lucide-react'
import { MAP_STYLE_OPTIONS } from '../../constants/mapConfig'

export default function MapStyleSwitcher({
  activeStyleId,
  disabled,
  onSelectStyle,
}) {
  return (
    <div
      role="group"
      aria-label="Map basemap style selector"
      className="flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 p-1 shadow-md backdrop-blur-sm"
    >
      <span className="hidden items-center gap-1 px-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase sm:inline-flex">
        <Layers className="h-3.5 w-3.5 text-[#15612B]" aria-hidden="true" />
        <span>Basemap</span>
      </span>

      {MAP_STYLE_OPTIONS.map((option) => {
        const isActive = activeStyleId === option.id
        return (
          <button
            key={option.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelectStyle(option.id)}
            aria-pressed={isActive}
            title={option.description}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              isActive
                ? 'bg-[#15612B] text-white shadow-xs'
                : 'text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

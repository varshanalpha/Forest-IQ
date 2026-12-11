import { BarChart2, FileText, Leaf, Map, Settings, Trees, X } from 'lucide-react'
import { NavLink, useLocation } from 'react-router-dom'

const NAV_ITEMS = [
  {
    id: 'live-map',
    label: 'Live Map',
    icon: Map,
    to: '/',
    matchPaths: ['/', '/forest-areas'],
    implemented: true,
  },
  {
    id: 'registered-areas',
    label: 'Registered Areas',
    icon: Trees,
    to: '/registered-areas',
    matchPaths: ['/registered-areas'],
    implemented: true,
  },
  {
    id: 'analysis',
    label: 'Analysis',
    icon: BarChart2,
    to: '/analysis',
    matchPrefix: '/analysis',
    implemented: true,
  },
  { id: 'reports', label: 'Reports', icon: FileText, implemented: false },
  { id: 'settings', label: 'Settings', icon: Settings, implemented: false },
]

function ForestSilhouetteWatermark() {
  return (
    <svg
      viewBox="0 0 240 120"
      aria-hidden="true"
      className="pointer-events-none w-full select-none text-emerald-700/12"
      fill="currentColor"
    >
      <path d="M0 120V86c18-10 38-12 58-4 24 9 44-16 68-18 22-2 42 12 66 4 18-6 34-4 48 6v46H0Z" />
      <path d="M22 104 34 62l12 42H22Zm16-24 10-34 10 34H38Zm34 32 14-48 14 48H72Zm32-12 9-30 9 30h-18Z" />
    </svg>
  )
}

export default function Sidebar({ isOpen, onClose }) {
  const { pathname } = useLocation()

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary navigation"
        className={`fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col justify-between border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="flex h-16 items-center justify-between px-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-lime-100 text-[#15612B] ring-1 ring-lime-300/70">
                <Leaf className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="text-lg font-bold tracking-tight text-slate-900">
                FOREST <span className="text-[#15612B]">IQ</span>
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="mt-4 space-y-1 px-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              if (item.implemented) {
                const isActive = item.matchPaths
                  ? item.matchPaths.includes(pathname)
                  : item.matchPrefix
                    ? pathname === item.matchPrefix ||
                      pathname.startsWith(`${item.matchPrefix}/`)
                    : false
                return (
                  <NavLink
                    key={item.id}
                    to={item.to}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => onClose?.()}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                      isActive
                        ? 'border-emerald-200/70 bg-[#EAF7EC] font-semibold text-[#15612B]'
                        : 'border-transparent font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`h-4.5 w-4.5 shrink-0 ${
                        isActive ? 'text-[#15612B]' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </NavLink>
                )
              }

              return (
                <div
                  key={item.id}
                  aria-disabled="true"
                  title={`${item.label} will be implemented in an upcoming phase`}
                  className="flex cursor-not-allowed items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-400 select-none"
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4.5 w-4.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-slate-400 uppercase">
                    Soon
                  </span>
                </div>
              )
            })}
          </nav>
        </div>

        <div className="overflow-hidden pt-4">
          <ForestSilhouetteWatermark />
        </div>
      </aside>
    </>
  )
}

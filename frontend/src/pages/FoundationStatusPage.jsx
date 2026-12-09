import { Database, Monitor, RefreshCw, Server } from 'lucide-react'
import StatusBadge from '../components/common/StatusBadge'
import { API_BASE_URL } from '../constants/config'
import { useSystemHealth } from '../hooks/useSystemHealth'
import MainLayout from '../layouts/MainLayout'

function getBackendStatus(isLoading, error, health) {
  if (isLoading) return { variant: 'checking', label: 'Checking' }
  if (error || !health) return { variant: 'disconnected', label: 'Disconnected' }
  if (health.api_status === 'ok') return { variant: 'connected', label: 'Connected' }
  return { variant: 'degraded', label: String(health.api_status || 'Degraded') }
}

function getDatabaseStatus(isLoading, error, health) {
  if (isLoading) return { variant: 'checking', label: 'Checking' }
  if (error || !health) return { variant: 'disconnected', label: 'Unavailable' }
  if (health.database_status === 'connected') {
    return { variant: 'connected', label: 'Connected' }
  }
  return { variant: 'disconnected', label: 'Disconnected' }
}

export default function FoundationStatusPage() {
  const { health, isLoading, error, lastCheckedAt, refresh } = useSystemHealth()

  const backendBadge = getBackendStatus(isLoading, error, health)
  const databaseBadge = getDatabaseStatus(isLoading, error, health)

  return (
    <MainLayout version={health?.version}>
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 shadow-2xl shadow-black/40">
        <div className="flex flex-col gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-widest text-emerald-400 uppercase">
              System Foundation
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-white">
              Connectivity &amp; Health Status
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Verifying core frontend, API service, and PostgreSQL / PostGIS connectivity.
            </p>
          </div>

          <button
            type="button"
            onClick={refresh}
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-emerald-500/40 hover:bg-slate-700/80 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Status</span>
          </button>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-slate-300">
                <Monitor className="h-4 w-4 text-emerald-400" />
                <span className="text-sm font-medium">Frontend</span>
              </div>
              <StatusBadge status="connected" label="Online" />
            </div>
            <p className="mt-4 text-xs text-slate-400">
              React + Vite runtime active and serving foundation interface.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-slate-300">
                <Server className="h-4 w-4 text-emerald-400" />
                <span className="text-sm font-medium">Backend API</span>
              </div>
              <StatusBadge status={backendBadge.variant} label={backendBadge.label} />
            </div>
            <p className="mt-4 truncate text-xs font-mono text-slate-400" title={API_BASE_URL}>
              {API_BASE_URL || 'VITE_API_BASE_URL not configured'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-slate-300">
                <Database className="h-4 w-4 text-emerald-400" />
                <span className="text-sm font-medium">Database</span>
              </div>
              <StatusBadge status={databaseBadge.variant} label={databaseBadge.label} />
            </div>
            <p className="mt-4 text-xs text-slate-400">
              {health?.database_name ? (
                <>
                  Target: <span className="font-mono text-slate-200">{health.database_name}</span>
                  {health.postgis_enabled ? ' (PostGIS enabled)' : ''}
                </>
              ) : (
                'Awaiting backend database health verification.'
              )}
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            <span className="font-medium">Connection error:</span> {error}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-4 text-xs text-slate-500">
          <span>API Version: {health?.version ?? '—'}</span>
          <span>
            Last checked: {lastCheckedAt ? lastCheckedAt.toLocaleTimeString() : '—'}
          </span>
        </div>
      </section>
    </MainLayout>
  )
}

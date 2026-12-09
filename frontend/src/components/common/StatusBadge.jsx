import { AlertTriangle, CheckCircle2, Loader2, XCircle } from 'lucide-react'

const VARIANT_STYLES = {
  connected: {
    container: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    icon: CheckCircle2,
  },
  degraded: {
    container: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    icon: AlertTriangle,
  },
  disconnected: {
    container: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
    icon: XCircle,
  },
  checking: {
    container: 'border-slate-700 bg-slate-800/70 text-slate-300',
    icon: Loader2,
  },
}

export default function StatusBadge({ status = 'checking', label }) {
  const variant = VARIANT_STYLES[status] || VARIANT_STYLES.checking
  const Icon = variant.icon

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium tracking-wide uppercase ${variant.container}`}
    >
      <Icon className={`h-3.5 w-3.5 ${status === 'checking' ? 'animate-spin' : ''}`} />
      <span>{label}</span>
    </span>
  )
}

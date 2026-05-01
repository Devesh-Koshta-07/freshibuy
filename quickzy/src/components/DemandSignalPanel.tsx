'use client'

import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Activity,
  ChevronRight,
  Flame,
  Loader2,
  Radio,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react'

type Cluster = {
  id: string
  categoryPath: string
  city: string
  area?: string
  signals: number
  priceCeiling: number
  status: string
  isFlashCell: boolean
  broadcastAt?: string
  expiryAt?: string
  createdAt: string
}

const formatCategory = (path: string) =>
  path
    .replace(/^grocery\//, '')
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')

const timeAgo = (d: string) => {
  const diff = Date.now() - new Date(d).getTime()
  const hrs = Math.floor(diff / 3600000)
  if (hrs < 1) return `${Math.floor(diff / 60000)}m ago`
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

const statusConfig: Record<string, { bg: string; text: string; label: string; icon: typeof Zap }> = {
  forming: { bg: 'bg-amber-500/12', text: 'text-amber-300', label: 'Forming', icon: Radio },
  active: { bg: 'bg-emerald-500/12', text: 'text-emerald-300', label: 'Active', icon: Activity },
  broadcast: { bg: 'bg-violet-500/12', text: 'text-violet-300', label: 'Live Bid', icon: Zap },
  won: { bg: 'bg-blue-500/12', text: 'text-blue-300', label: 'Won', icon: TrendingUp },
  fulfilled: { bg: 'bg-green-500/12', text: 'text-green-300', label: 'Fulfilled', icon: TrendingUp },
}

export default function DemandSignalPanel({ city }: { city?: string }) {
  const [clusters, setClusters] = useState<Cluster[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const qs = city ? `?city=${encodeURIComponent(city)}&limit=8` : '?limit=8'
        const res = await fetch(`/api/pulse/clusters${qs}`)
        const data = await res.json()
        setClusters(data.clusters ?? [])
      } catch {
        setClusters([])
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [city])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
      </div>
    )
  }

  if (!clusters.length) return null

  return (
    <section className="rounded-[2rem] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(28,43,28,0.96)_0%,rgba(15,26,15,0.98)_100%)] p-5 shadow-[0_24px_60px_-44px_rgba(0,0,0,0.24)] sm:p-6">
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[0.9rem] bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-[0_14px_32px_-20px_rgba(139,92,246,0.5)]">
            <Activity className="h-5 w-5 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-white">
              Live Demand Signals
            </h2>
            <p className="text-xs text-white/45">PULSE network · real-time demand clusters</p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/8 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          Live
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <AnimatePresence mode="popLayout">
          {clusters.map((cluster, i) => {
            const cfg = statusConfig[cluster.status] || statusConfig.active
            const StatusIcon = cfg.icon
            return (
              <motion.div
                key={cluster.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ delay: i * 0.04, duration: 0.28 }}
                className="group relative overflow-hidden rounded-[1.4rem] border border-white/8 bg-white/[0.03] p-4 transition-all hover:border-white/14 hover:bg-white/[0.05]"
              >
                {/* Flash cell indicator */}
                {cluster.isFlashCell && (
                  <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-orange-500/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.15em] text-orange-300">
                    <Flame className="h-3 w-3" />
                    Flash
                  </div>
                )}

                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${cfg.bg}`}
                  >
                    <StatusIcon className={`h-4 w-4 ${cfg.text}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-white">
                      {formatCategory(cluster.categoryPath)}
                    </p>
                    <p className="mt-0.5 text-xs text-white/40">
                      {cluster.area ? `${cluster.area}, ${cluster.city}` : cluster.city}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-4">
                  <div className="flex items-center gap-1.5 text-xs">
                    <Users className="h-3.5 w-3.5 text-white/30" />
                    <span className="font-semibold text-white/70">
                      {cluster.signals.toLocaleString()} signals
                    </span>
                  </div>
                  <div className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${cfg.bg} ${cfg.text}`}>
                    {cfg.label}
                  </div>
                  <span className="ml-auto text-[10px] text-white/25">
                    {timeAgo(cluster.createdAt)}
                  </span>
                </div>

                {/* Price ceiling bar */}
                <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/5">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(100, (cluster.signals / 100) * 100)}%` }}
                    transition={{ delay: i * 0.04 + 0.2, duration: 0.5 }}
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500"
                  />
                </div>
                <div className="mt-1 flex justify-between text-[10px] text-white/25">
                  <span>₹{cluster.priceCeiling} ceiling</span>
                  <span className="flex items-center gap-1">
                    View <ChevronRight className="h-3 w-3" />
                  </span>
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </section>
  )
}

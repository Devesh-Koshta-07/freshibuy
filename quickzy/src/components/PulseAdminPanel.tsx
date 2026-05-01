'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Activity, BarChart3, DollarSign, Hexagon, Loader2, Lock, TrendingUp, Users, Zap } from 'lucide-react'
import { useSession } from 'next-auth/react'

type Stats = {
  quarter: string
  clusters: { total: number; active: number; broadcast: number; won: number; fulfilled: number; expired: number }
  bids: { total: number; won: number }
  dgp: { totalPoints: number; uniqueUsers: number }
  pool: { totalGmv: number; poolAmount: number; adminReserve: number; distributable: number }
  topClusters: { id: string; categoryPath: string; city: string; area?: string; signals: number; status: string; isFlashCell: boolean }[]
}

const card = 'rounded-[1.5rem] border border-white/8 bg-white/[0.03] p-5'
const fmtCat = (p: string) => p.replace(/^grocery\//, '').split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
const money = (v: number) => `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(v)}`

export default function PulseAdminPanel() {
  const { data: session } = useSession()
  const [stats, setStats] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)

  const isSuperAdmin = session?.user?.role === 'superadmin'

  const load = useCallback(async () => {
    if (!isSuperAdmin) { setLoading(false); return }
    setLoading(true)
    try { const r = await fetch('/api/pulse/admin/stats'); const j = await r.json(); if (r.ok) setStats(j) } catch {} finally { setLoading(false) }
  }, [isSuperAdmin])

  useEffect(() => { void load() }, [load])

  if (!isSuperAdmin) return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <Lock className="h-10 w-10 text-red-400/40" />
      <p className="mt-3 text-sm font-semibold text-white/40">Superadmin access required</p>
      <p className="mt-1 text-xs text-white/25">You don&apos;t have permission to view PULSE analytics.</p>
    </div>
  )

  if (loading) return <div className="flex items-center justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-violet-400" /></div>
  if (!stats) return <p className="text-center text-sm text-white/40">Failed to load PULSE analytics</p>

  const metrics = [
    { label: 'Active Clusters', value: stats.clusters.active, icon: Activity, color: 'from-emerald-500 to-green-600' },
    { label: 'Broadcasting', value: stats.clusters.broadcast, icon: Zap, color: 'from-violet-500 to-fuchsia-600' },
    { label: 'Won Bids', value: stats.bids.won, icon: TrendingUp, color: 'from-blue-500 to-cyan-600' },
    { label: 'DGP Users', value: stats.dgp.uniqueUsers, icon: Users, color: 'from-amber-500 to-orange-600' },
    { label: 'Total DGP', value: stats.dgp.totalPoints.toLocaleString(), icon: Hexagon, color: 'from-pink-500 to-rose-600' },
    { label: 'Pool GMV', value: money(stats.pool.totalGmv), icon: DollarSign, color: 'from-teal-500 to-emerald-600' },
  ]

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600"><BarChart3 className="h-6 w-6 text-white" /></div>
        <div><h2 className="text-xl font-bold text-white">PULSE Network Analytics</h2><p className="text-xs text-white/40">{stats.quarter} · Real-time network health</p></div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {metrics.map((m, i) => (
          <motion.div key={m.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className={card}>
            <div className={`mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${m.color}`}><m.icon className="h-4 w-4 text-white" /></div>
            <p className="text-xl font-extrabold text-white">{m.value}</p>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-white/35">{m.label}</p>
          </motion.div>
        ))}
      </div>

      {/* Commerce Pool */}
      <div className={`${card} border-emerald-500/15`}>
        <h3 className="text-sm font-bold text-white mb-3">Commerce Pool</h3>
        <div className="grid grid-cols-3 gap-4 text-center">
          <div><p className="text-lg font-extrabold text-emerald-300">{money(stats.pool.poolAmount)}</p><p className="text-[10px] text-white/35">Pool Total</p></div>
          <div><p className="text-lg font-extrabold text-amber-300">{money(stats.pool.adminReserve)}</p><p className="text-[10px] text-white/35">Admin Reserve</p></div>
          <div><p className="text-lg font-extrabold text-violet-300">{money(stats.pool.distributable)}</p><p className="text-[10px] text-white/35">Distributable</p></div>
        </div>
      </div>

      {/* Cluster Lifecycle */}
      <div className={card}>
        <h3 className="text-sm font-bold text-white mb-3">Cluster Lifecycle</h3>
        <div className="flex items-center gap-2 text-xs">
          {Object.entries(stats.clusters).filter(([k]) => k !== 'total').map(([status, count]) => (
            <div key={status} className="flex-1 rounded-lg border border-white/6 bg-white/[0.02] p-2 text-center">
              <p className="text-base font-bold text-white">{count}</p>
              <p className="text-[9px] uppercase tracking-wider text-white/30">{status}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Top Clusters */}
      {stats.topClusters.length > 0 && (
        <div className={card}>
          <h3 className="text-sm font-bold text-white mb-3">Top Demand Clusters</h3>
          <div className="space-y-2">
            {stats.topClusters.map(c => (
              <div key={c.id} className="flex items-center gap-3 rounded-lg border border-white/6 bg-white/[0.02] px-3 py-2">
                <span className="text-sm font-semibold text-white">{fmtCat(c.categoryPath)}</span>
                <span className="text-xs text-white/30">{c.city}</span>
                <span className="ml-auto text-xs font-bold text-violet-300">{c.signals} signals</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

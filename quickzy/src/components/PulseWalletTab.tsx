'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Activity, Award, ChevronDown, Coins, Hexagon, Layers, Loader2, RefreshCw, Sparkles, TrendingUp, Zap } from 'lucide-react'

type CategoryDgp = { categoryPath: string; dgp: number; lifetime: number }
type ClusterEntry = { id: string; categoryPath: string; city: string; area?: string; signals: number; status: string; isFlashCell: boolean }
type PulseWalletData = { quarter: string; totalDgp: number; lifetimeDgp: number; categories: CategoryDgp[]; clusters: ClusterEntry[]; poolDividend: number; userAreas: string[] }

const cardClass = 'relative overflow-hidden rounded-[1.75rem] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(28,43,28,0.96)_0%,rgba(15,26,15,0.98)_100%)] p-6 shadow-[0_24px_70px_-56px_rgba(0,0,0,0.45)] backdrop-blur-2xl'
const money = (v: number) => `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v)}`
const formatCat = (p: string) => p.replace(/^grocery\//, '').split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
const statusColor: Record<string, string> = { forming: 'text-amber-300 bg-amber-500/12', active: 'text-emerald-300 bg-emerald-500/12', broadcast: 'text-violet-300 bg-violet-500/12', won: 'text-blue-300 bg-blue-500/12', fulfilled: 'text-green-300 bg-green-500/12' }

export default function PulseWalletTab() {
  const [data, setData] = useState<PulseWalletData | null>(null)
  const [loading, setLoading] = useState(true)
  const [showCats, setShowCats] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try { const r = await fetch('/api/pulse/wallet', { credentials: 'include' }); const j = await r.json(); if (!r.ok) throw new Error(j.message); setData(j) } catch { setData(null) } finally { setLoading(false) }
  }, [])

  useEffect(() => { void loadData() }, [loadData])

  if (loading && !data) return <div className="flex items-center justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-violet-400" /></div>
  if (!data) return <div className={`${cardClass} text-center`}><Zap className="mx-auto h-10 w-10 text-violet-400/40" /><p className="mt-3 text-sm font-semibold text-white/50">Start requesting products to earn Demand Genome Points</p></div>

  return (
    <div className="space-y-6">
      {/* DGP Balance */}
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className={`${cardClass} border-violet-500/20`}>
        <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 20% 0%, rgba(139,92,246,0.2), transparent 50%), radial-gradient(circle at 80% 100%, rgba(236,72,153,0.12), transparent 50%)' }} />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-[0_18px_40px_-20px_rgba(139,92,246,0.5)]"><Hexagon className="h-7 w-7 text-white" /></div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-white/45">Demand Genome Points</p>
                <motion.p key={data.totalDgp} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="text-4xl font-extrabold tracking-[-0.04em] text-white">{data.totalDgp.toLocaleString('en-IN')} <span className="text-lg font-medium text-white/35">DGP</span></motion.p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-4 text-xs text-white/40">
              <span><Sparkles className="mr-1 inline h-3 w-3 text-violet-400" />Lifetime: {data.lifetimeDgp.toLocaleString('en-IN')}</span>
              <span><Layers className="mr-1 inline h-3 w-3 text-fuchsia-400" />{data.quarter}</span>
            </div>
          </div>
          <button onClick={() => void loadData()} className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-white/70 transition hover:bg-white/10"><RefreshCw className="h-4 w-4" /></button>
        </div>
      </motion.div>

      {/* Commerce Pool Dividend */}
      {data.poolDividend > 0 && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className={`${cardClass} border-emerald-500/15`}>
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 shadow-[0_14px_32px_-18px_rgba(34,197,94,0.4)]"><Coins className="h-6 w-6 text-white" /></div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/40">Commerce Pool Dividend</p>
              <p className="text-2xl font-extrabold text-emerald-300">{money(data.poolDividend)}</p>
              <p className="mt-0.5 text-[10px] text-white/30">Quarterly share · {data.userAreas.join(', ') || 'All areas'}</p>
            </div>
          </div>
        </motion.div>
      )}

      {/* Category Breakdown */}
      {data.categories.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className={cardClass}>
          <button type="button" onClick={() => setShowCats(s => !s)} className="flex w-full items-center justify-between">
            <div className="flex items-center gap-2"><Award className="h-5 w-5 text-amber-400" /><h2 className="text-lg font-bold text-white">DGP by Category</h2><span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 text-xs font-semibold text-violet-300">{data.categories.length}</span></div>
            <ChevronDown className={`h-5 w-5 text-white/40 transition-transform ${showCats ? 'rotate-180' : ''}`} />
          </button>
          <AnimatePresence>
            {showCats && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
                <div className="mt-4 space-y-2">
                  {data.categories.sort((a, b) => b.dgp - a.dgp).map(cat => {
                    const pct = data.totalDgp > 0 ? Math.round((cat.dgp / data.totalDgp) * 100) : 0
                    return (
                      <div key={cat.categoryPath} className="rounded-[1.1rem] border border-white/6 bg-white/[0.02] p-3">
                        <div className="flex items-center justify-between"><p className="text-sm font-semibold text-white">{formatCat(cat.categoryPath)}</p><p className="text-sm font-bold tabular-nums text-violet-300">{cat.dgp.toLocaleString()} DGP</p></div>
                        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/5"><motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.5 }} className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500" /></div>
                      </div>
                    )
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}

      {/* Active Clusters */}
      {data.clusters.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }} className={cardClass}>
          <div className="mb-4 flex items-center gap-2"><Activity className="h-5 w-5 text-fuchsia-400" /><h2 className="text-lg font-bold text-white">Your Demand Clusters</h2></div>
          <div className="space-y-2">
            {data.clusters.map((c, i) => (
              <motion.div key={c.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} className="flex items-center gap-3 rounded-[1.1rem] border border-white/6 bg-white/[0.02] px-4 py-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/12"><TrendingUp className="h-4 w-4 text-violet-300" /></div>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-white">{formatCat(c.categoryPath)}</p><p className="text-[11px] text-white/35">{c.area ? `${c.area}, ${c.city}` : c.city} · {c.signals} signals</p></div>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusColor[c.status] || 'text-white/40 bg-white/5'}`}>{c.status}</span>
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}
    </div>
  )
}

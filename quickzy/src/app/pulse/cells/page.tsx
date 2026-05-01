'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useSession } from 'next-auth/react'
import Link from 'next/link'
import {
  ArrowLeft, BarChart3, CheckCircle2, Clock, Flame, Globe2,
  Hexagon, Loader2, Lock, Radio, Truck, Users, Zap,
} from 'lucide-react'
import Nav from '@/components/Nav'

type Cluster = {
  id: string; categoryPath: string; city: string; area?: string
  signals: number; priceCeiling: number; status: string
  isFlashCell: boolean; broadcastAt?: string; expiryAt?: string
  winnerSeller?: string; createdAt: string
}

const cardClass = 'relative overflow-hidden rounded-[1.75rem] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(28,43,28,0.96)_0%,rgba(15,26,15,0.98)_100%)] p-6 shadow-[0_24px_70px_-56px_rgba(0,0,0,0.45)] backdrop-blur-2xl'
const fmtCat = (p: string) => p.replace(/^grocery\//, '').split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
const money = (v: number) => `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(v)}`

const LIFECYCLE = [
  { key: 'forming', label: 'Forming', icon: Users, color: 'bg-amber-400', desc: 'Signals accumulating' },
  { key: 'active', label: 'Active', icon: Zap, color: 'bg-emerald-400', desc: 'Threshold reached' },
  { key: 'broadcast', label: 'Broadcast', icon: Radio, color: 'bg-violet-400', desc: 'Sent to sellers' },
  { key: 'won', label: 'Won', icon: CheckCircle2, color: 'bg-blue-400', desc: 'Seller committed' },
  { key: 'fulfilled', label: 'Fulfilled', icon: Truck, color: 'bg-green-400', desc: 'Delivered' },
]

const statusColor: Record<string, string> = {
  forming: 'border-amber-500/25 bg-amber-500/8',
  active: 'border-emerald-500/25 bg-emerald-500/8',
  broadcast: 'border-violet-500/25 bg-violet-500/8',
  won: 'border-blue-500/25 bg-blue-500/8',
  fulfilled: 'border-green-500/25 bg-green-500/8',
}
const statusText: Record<string, string> = {
  forming: 'text-amber-300', active: 'text-emerald-300', broadcast: 'text-violet-300',
  won: 'text-blue-300', fulfilled: 'text-green-300',
}

type FilterStatus = 'all' | 'forming' | 'active' | 'broadcast' | 'won' | 'fulfilled'

export default function SupplyCellsPage() {
  const { data: session, status } = useSession()
  const [clusters, setClusters] = useState<Cluster[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<FilterStatus>('all')
  const [expanded, setExpanded] = useState<string | null>(null)

  const navUser = session?.user ? { ...session.user, _id: session.user.id, role: session.user.role as any } : null

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = filter === 'all' ? '' : `?status=${filter}`
      const res = await fetch(`/api/pulse/clusters${params}&limit=50`)
      const data = await res.json()
      setClusters(data.clusters ?? [])
    } catch { setClusters([]) }
    finally { setLoading(false) }
  }, [filter])

  useEffect(() => { void load() }, [load])

  if (status === 'loading') return <div className="flex min-h-screen items-center justify-center bg-[var(--freshiby-bg)]"><Loader2 className="h-10 w-10 animate-spin text-violet-400" /></div>
  if (status === 'unauthenticated') return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--freshiby-bg)] px-4 text-center">
      <Lock className="h-12 w-12 text-violet-400/40" />
      <p className="mt-4 text-lg font-bold text-white">Sign in to view Supply Cells</p>
      <Link href="/signin" className="mt-6 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-600 px-8 py-3 text-sm font-bold text-white shadow-lg hover:opacity-90">Sign In</Link>
    </div>
  )

  const stageIdx = (s: string) => LIFECYCLE.findIndex(l => l.key === s)
  const counts = clusters.reduce<Record<string, number>>((acc, c) => { acc[c.status] = (acc[c.status] || 0) + 1; return acc }, {})
  const filtered = filter === 'all' ? clusters : clusters.filter(c => c.status === filter)
  const timeAgo = (d: string) => { const m = Math.floor((Date.now() - new Date(d).getTime()) / 60000); if (m < 60) return `${m}m`; const h = Math.floor(m / 60); if (h < 24) return `${h}h`; return `${Math.floor(h / 24)}d` }

  return (
    <div className="min-h-screen bg-[var(--freshiby-bg)]">
      <Nav user={navUser} />
      <div className="mx-auto max-w-5xl px-4 py-8 md:px-6 md:py-12">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <Link href="/pulse" className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/40 transition hover:text-white/70"><ArrowLeft className="h-3.5 w-3.5" /> Back to PULSE</Link>
          <div className="mt-4 flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-500 to-pink-600 shadow-[0_18px_40px_-18px_rgba(236,72,153,0.5)]"><Radio className="h-7 w-7 text-white" /></div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-white">Self-Organizing <span className="bg-gradient-to-r from-fuchsia-400 to-pink-400 bg-clip-text text-transparent">Supply Cells</span></h1>
              <p className="mt-0.5 text-sm text-white/40">Demand clusters that auto-form, broadcast, and get fulfilled</p>
            </div>
          </div>
        </motion.div>

        {/* Lifecycle Explainer */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className={`${cardClass} mb-6`}>
          <h3 className="mb-4 text-sm font-bold uppercase tracking-[0.15em] text-white/50">Cell Lifecycle</h3>
          <div className="flex items-center gap-0">
            {LIFECYCLE.map((stage, i) => (
              <div key={stage.key} className="flex flex-1 flex-col items-center">
                <div className="relative">
                  <div className={`flex h-11 w-11 items-center justify-center rounded-full ${stage.color} shadow-lg`}>
                    <stage.icon className="h-5 w-5 text-white" />
                  </div>
                  {counts[stage.key] ? <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[9px] font-bold text-black">{counts[stage.key]}</span> : null}
                </div>
                {i < LIFECYCLE.length - 1 && <div className="absolute" />}
                <p className="mt-2 text-[11px] font-bold text-white">{stage.label}</p>
                <p className="text-[9px] text-white/35">{stage.desc}</p>
              </div>
            ))}
          </div>
          {/* Progress bar */}
          <div className="mt-4 flex gap-1">
            {LIFECYCLE.map((stage, i) => (
              <div key={stage.key} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
                <motion.div initial={{ width: 0 }} animate={{ width: counts[stage.key] ? '100%' : '0%' }} transition={{ duration: 0.6, delay: i * 0.1 }}
                  className={`absolute inset-y-0 left-0 rounded-full ${stage.color}`} />
              </div>
            ))}
          </div>
        </motion.div>

        {/* Filter Chips */}
        <div className="mb-6 flex flex-wrap gap-2">
          {(['all', ...LIFECYCLE.map(l => l.key)] as FilterStatus[]).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${filter === f ? 'bg-violet-500/20 text-white ring-1 ring-violet-500/30' : 'bg-white/5 text-white/40 hover:bg-white/10'}`}
            >{f === 'all' ? `All (${clusters.length})` : `${f} (${counts[f] || 0})`}</button>
          ))}
        </div>

        {/* Cluster Grid */}
        {loading ? <div className="flex items-center justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-violet-400" /></div> : (
          <>
            {!filtered.length && <div className={`${cardClass} text-center`}><Globe2 className="mx-auto h-10 w-10 text-white/15" /><p className="mt-3 text-sm text-white/40">No cells in this stage</p></div>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((c, i) => {
                const si = stageIdx(c.status)
                const isExpanded = expanded === c.id
                return (
                  <motion.div key={c.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }}
                    className={`group cursor-pointer rounded-[1.5rem] border p-5 transition ${statusColor[c.status] || 'border-white/8 bg-white/[0.03]'}`}
                    onClick={() => setExpanded(isExpanded ? null : c.id)}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        {c.isFlashCell && <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-orange-500/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-orange-300"><Flame className="h-3 w-3" />Flash</span>}
                        <p className="text-base font-bold text-white">{fmtCat(c.categoryPath)}</p>
                        <p className="mt-0.5 text-xs text-white/40">{c.area ? `${c.area}, ${c.city}` : c.city}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${statusText[c.status] || 'text-white/40'}`}>{c.status}</span>
                    </div>

                    <div className="mt-3 flex items-center gap-4 text-xs text-white/50">
                      <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{c.signals}</span>
                      <span className="flex items-center gap-1"><BarChart3 className="h-3.5 w-3.5" />{money(c.priceCeiling)}</span>
                      <span className="ml-auto text-[10px] text-white/30">{timeAgo(c.createdAt)} ago</span>
                    </div>

                    {/* Lifecycle Progress */}
                    <div className="mt-3 flex gap-0.5">
                      {LIFECYCLE.map((stage, j) => (
                        <div key={stage.key} className={`h-1 flex-1 rounded-full transition-all ${j <= si ? stage.color : 'bg-white/5'}`} />
                      ))}
                    </div>

                    {/* Expanded Details */}
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                          <div className="mt-4 space-y-2 border-t border-white/8 pt-3">
                            {c.broadcastAt && <p className="text-[11px] text-white/40"><Radio className="mr-1 inline h-3 w-3 text-violet-400" />Broadcast: {new Date(c.broadcastAt).toLocaleDateString()}</p>}
                            {c.expiryAt && <p className="text-[11px] text-white/40"><Clock className="mr-1 inline h-3 w-3 text-amber-400" />Expires: {new Date(c.expiryAt).toLocaleDateString()}</p>}
                            {c.winnerSeller && <p className="text-[11px] text-white/40"><CheckCircle2 className="mr-1 inline h-3 w-3 text-emerald-400" />Seller: {c.winnerSeller}</p>}
                            <p className="text-[10px] text-white/25">Cell ID: {c.id.slice(-8)}</p>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )
              })}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

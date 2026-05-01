'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useSession } from 'next-auth/react'
import Link from 'next/link'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  Crown,
  Flame,
  Gavel,
  Globe2,
  Hexagon,
  Layers,
  Loader2,
  Lock,
  Medal,
  Network,
  Radio,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Users,
  Zap,
} from 'lucide-react'
import toast from 'react-hot-toast'
import Nav from '@/components/Nav'

/* ─── Types ───────────────────────────────────────────────── */
type DgpHolder = { userId: string; name: string; image?: string; totalDgp: number; rank: number }
type Cluster = { id: string; categoryPath: string; city: string; area?: string; signals: number; priceCeiling: number; status: string; isFlashCell: boolean }
type WalletData = { quarter: string; totalDgp: number; lifetimeDgp: number; poolDividend: number }

/* ─── Constants ───────────────────────────────────────────── */
const cardClass = 'relative overflow-hidden rounded-[1.75rem] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(28,43,28,0.96)_0%,rgba(15,26,15,0.98)_100%)] p-6 shadow-[0_24px_70px_-56px_rgba(0,0,0,0.45)] backdrop-blur-2xl'
const fmtCat = (p: string) => p.replace(/^grocery\//, '').split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
const money = (v: number) => `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(v)}`

type Tab = 'overview' | 'clusters' | 'leaderboard'

export default function PulseNetworkPage() {
  const { data: session, status } = useSession()
  const [tab, setTab] = useState<Tab>('overview')
  const [wallet, setWallet] = useState<WalletData | null>(null)
  const [leaderboard, setLeaderboard] = useState<DgpHolder[]>([])
  const [clusters, setClusters] = useState<Cluster[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [wRes, lRes, cRes] = await Promise.all([
        fetch('/api/pulse/wallet', { credentials: 'include' }).then(r => r.json()).catch(() => null),
        fetch('/api/pulse/leaderboard', { credentials: 'include' }).then(r => r.json()).catch(() => ({ leaderboard: [] })),
        fetch('/api/pulse/clusters?status=active,broadcast&limit=20').then(r => r.json()).catch(() => ({ clusters: [] })),
      ])
      if (wRes && !wRes.message) setWallet(wRes)
      setLeaderboard(lRes.leaderboard ?? [])
      setClusters(cRes.clusters ?? [])
    } catch { /* ignore */ }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { if (status === 'authenticated') void load() }, [status, load])

  if (status === 'loading') return <div className="flex min-h-screen items-center justify-center bg-[var(--freshiby-bg)]"><Loader2 className="h-10 w-10 animate-spin text-violet-400" /></div>
  if (status === 'unauthenticated') return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--freshiby-bg)] px-4 text-center">
      <Lock className="h-12 w-12 text-violet-400/40" />
      <p className="mt-4 text-lg font-bold text-white">Sign in to access PULSE Network</p>
      <p className="mt-1 text-sm text-white/40">Join the demand-driven commerce revolution</p>
      <Link href="/login" className="mt-6 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-600 px-8 py-3 text-sm font-bold text-white shadow-lg hover:opacity-90">Sign In</Link>
    </div>
  )

  const navUser = session?.user ? {
    ...session.user,
    _id: session.user.id,
    role: session.user.role as any /* eslint-disable-line @typescript-eslint/no-explicit-any */
  } : null

  const myRank = leaderboard.findIndex(h => h.userId === session?.user?.id) + 1

  const tabs: { key: Tab; label: string; icon: typeof Activity }[] = [
    { key: 'overview', label: 'Overview', icon: Network },
    { key: 'clusters', label: 'Clusters', icon: Radio },
    { key: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  ]

  return (
    <div className="min-h-screen bg-[var(--freshiby-bg)]">
      <Nav user={navUser} />
      <div className="mx-auto max-w-5xl px-4 py-8 md:px-6 md:py-12">

        {/* ═══ Header ═══ */}
        <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <Link href="/demand" className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/40 transition hover:text-white/70"><ArrowLeft className="h-3.5 w-3.5" /> Back to Demand Feed</Link>
          <div className="mt-4 flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-[0_20px_50px_-20px_rgba(139,92,246,0.5)]">
              <Hexagon className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-white">PULSE <span className="bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">3.0</span></h1>
              <p className="mt-0.5 text-sm text-white/40">Living Commerce Network — Demand. Signal. Earn.</p>
            </div>
          </div>
        </motion.div>

        {/* ═══ Tab Navigation ═══ */}
        <div className="mb-8 flex gap-2 rounded-2xl border border-white/8 bg-white/[0.02] p-1.5">
          {tabs.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-all ${
                tab === t.key
                  ? 'bg-gradient-to-r from-violet-500/20 to-fuchsia-500/20 text-white shadow-inner'
                  : 'text-white/40 hover:bg-white/5 hover:text-white/60'
              }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-24"><Loader2 className="h-10 w-10 animate-spin text-violet-400" /></div>
        ) : (
          <AnimatePresence mode="wait">
            {/* ═══ OVERVIEW TAB ═══ */}
            {tab === 'overview' && (
              <motion.div key="overview" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="space-y-6">

                {/* Stats Row */}
                <div className="grid gap-4 sm:grid-cols-3">
                  {/* My DGP */}
                  <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.05 }} className={`${cardClass} border-violet-500/20`}>
                    <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 30% 0%, rgba(139,92,246,0.2), transparent 50%)' }} />
                    <div className="relative">
                      <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/35">My DGP</p>
                      <p className="mt-1 text-3xl font-extrabold tracking-[-0.03em] text-white">{wallet?.totalDgp?.toLocaleString('en-IN') ?? '0'}</p>
                      <div className="mt-2 flex items-center gap-2 text-[11px] text-white/35">
                        <Sparkles className="h-3 w-3 text-violet-400" /> Lifetime: {wallet?.lifetimeDgp?.toLocaleString('en-IN') ?? '0'}
                      </div>
                    </div>
                  </motion.div>

                  {/* My Rank */}
                  <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }} className={`${cardClass} border-amber-500/15`}>
                    <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 70% 20%, rgba(245,158,11,0.15), transparent 50%)' }} />
                    <div className="relative">
                      <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/35">My Rank</p>
                      <p className="mt-1 text-3xl font-extrabold tracking-[-0.03em] text-white">
                        {myRank > 0 ? `#${myRank}` : '—'}
                        {myRank === 1 && <Crown className="ml-2 inline h-6 w-6 text-amber-400" />}
                        {myRank === 2 && <Medal className="ml-2 inline h-5 w-5 text-slate-300" />}
                        {myRank === 3 && <Medal className="ml-2 inline h-5 w-5 text-amber-600" />}
                      </p>
                      <p className="mt-2 text-[11px] text-white/35">{wallet?.quarter ?? 'Q1-2026'}</p>
                    </div>
                  </motion.div>

                  {/* Commerce Dividend */}
                  <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.15 }} className={`${cardClass} border-emerald-500/15`}>
                    <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 80%, rgba(34,197,94,0.15), transparent 50%)' }} />
                    <div className="relative">
                      <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/35">Commerce Dividend</p>
                      <p className="mt-1 text-3xl font-extrabold tracking-[-0.03em] text-emerald-300">{money(wallet?.poolDividend ?? 0)}</p>
                      <p className="mt-2 text-[11px] text-white/35">Quarterly earnings from network</p>
                    </div>
                  </motion.div>
                </div>

                {/* How It Works */}
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className={`${cardClass}`}>
                  <h3 className="flex items-center gap-2 text-lg font-bold text-white"><Layers className="h-5 w-5 text-fuchsia-400" /> How PULSE 3.0 Works</h3>
                  <div className="mt-5 grid gap-4 sm:grid-cols-4">
                    {[
                      { icon: Target, color: 'from-violet-500 to-violet-600', title: 'Signal Demand', desc: 'Request products you want — earn DGP points for every action', points: '+40 DGP' },
                      { icon: Users, color: 'from-fuchsia-500 to-pink-600', title: 'Form Clusters', desc: 'When enough people signal, a demand cluster auto-forms', points: 'Auto' },
                      { icon: Gavel, color: 'from-amber-500 to-orange-600', title: 'Sellers Bid', desc: 'Verified sellers compete to fulfill cluster at best price', points: 'Live' },
                      { icon: Award, color: 'from-emerald-500 to-green-600', title: 'Earn Rewards', desc: 'DGP holders earn dividends from commerce pool', points: '₹₹₹' },
                    ].map((step, i) => (
                      <motion.div key={step.title} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.05 }} className="group rounded-2xl border border-white/6 bg-white/[0.02] p-4 transition hover:border-white/12 hover:bg-white/[0.04]">
                        <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${step.color} shadow-lg`}>
                          <step.icon className="h-5 w-5 text-white" />
                        </div>
                        <h4 className="mt-3 text-sm font-bold text-white">{step.title}</h4>
                        <p className="mt-1 text-[11px] leading-relaxed text-white/40">{step.desc}</p>
                        <span className="mt-2 inline-block rounded-full bg-white/5 px-2 py-0.5 text-[9px] font-bold text-violet-300">{step.points}</span>
                      </motion.div>
                    ))}
                  </div>
                </motion.div>

                {/* Quick Links */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Link href="/pulse/rewards" className="group flex items-center gap-4 rounded-2xl border border-white/8 bg-white/[0.02] p-5 text-left transition hover:border-violet-500/25 hover:bg-white/[0.04]">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/20 to-fuchsia-500/20"><Sparkles className="h-6 w-6 text-violet-400" /></div>
                    <div><p className="text-sm font-bold text-white">DGP Rewards</p><p className="text-xs text-white/40">View earning rules & activity feed</p></div>
                    <ArrowRight className="ml-auto h-5 w-5 text-white/20 transition group-hover:text-violet-400" />
                  </Link>
                  <Link href="/pulse/cells" className="group flex items-center gap-4 rounded-2xl border border-white/8 bg-white/[0.02] p-5 text-left transition hover:border-fuchsia-500/25 hover:bg-white/[0.04]">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-500/20 to-pink-500/20"><Radio className="h-6 w-6 text-fuchsia-400" /></div>
                    <div><p className="text-sm font-bold text-white">Supply Cells</p><p className="text-xs text-white/40">{clusters.length} self-organizing clusters</p></div>
                    <ArrowRight className="ml-auto h-5 w-5 text-white/20 transition group-hover:text-fuchsia-400" />
                  </Link>
                  <Link href="/pulse/dividends" className="group flex items-center gap-4 rounded-2xl border border-white/8 bg-white/[0.02] p-5 text-left transition hover:border-emerald-500/25 hover:bg-white/[0.04]">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/20 to-green-500/20"><Award className="h-6 w-6 text-emerald-400" /></div>
                    <div><p className="text-sm font-bold text-white">Commerce Dividends</p><p className="text-xs text-white/40">Quarterly earnings & payout history</p></div>
                    <ArrowRight className="ml-auto h-5 w-5 text-white/20 transition group-hover:text-emerald-400" />
                  </Link>
                  <Link href="/pulse/bids" className="group flex items-center gap-4 rounded-2xl border border-white/8 bg-white/[0.02] p-5 text-left transition hover:border-amber-500/25 hover:bg-white/[0.04]">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500/20 to-orange-500/20"><Trophy className="h-6 w-6 text-amber-400" /></div>
                    <div><p className="text-sm font-bold text-white">Seller Bid Console</p><p className="text-xs text-white/40">Compete to fulfill demand clusters</p></div>
                    <ArrowRight className="ml-auto h-5 w-5 text-white/20 transition group-hover:text-amber-400" />
                  </Link>
                </div>
              </motion.div>
            )}

            {/* ═══ CLUSTERS TAB ═══ */}
            {tab === 'clusters' && (
              <motion.div key="clusters" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600"><Radio className="h-6 w-6 text-white" /></div>
                    <div><h2 className="text-xl font-bold text-white">Live Demand Clusters</h2><p className="text-xs text-white/40">{clusters.length} active clusters seeking supply</p></div>
                  </div>
                  <button onClick={() => void load()} className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-white/60 hover:bg-white/10">Refresh</button>
                </div>

                {!clusters.length && <div className={`${cardClass} text-center`}><Globe2 className="mx-auto h-10 w-10 text-white/15" /><p className="mt-3 text-sm text-white/40">No active clusters right now — keep requesting!</p></div>}

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {clusters.map((c, i) => (
                    <motion.div key={c.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
                      className="group relative rounded-[1.5rem] border border-white/8 bg-white/[0.03] p-5 transition hover:border-white/14 hover:bg-white/[0.05]"
                    >
                      {c.isFlashCell && <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-orange-500/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-orange-300"><Flame className="h-3 w-3" /> Flash</div>}
                      <p className="text-base font-bold text-white">{fmtCat(c.categoryPath)}</p>
                      <p className="mt-1 text-xs text-white/40">{c.area ? `${c.area}, ${c.city}` : c.city}</p>
                      <div className="mt-3 flex items-center gap-4 text-xs text-white/50">
                        <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{c.signals} signals</span>
                        <span className="flex items-center gap-1"><BarChart3 className="h-3.5 w-3.5" />{money(c.priceCeiling)} cap</span>
                      </div>
                      <div className="mt-3">
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                          c.status === 'active' ? 'bg-emerald-500/12 text-emerald-300'
                          : c.status === 'broadcast' ? 'bg-violet-500/12 text-violet-300'
                          : 'bg-white/5 text-white/40'
                        }`}>{c.status}</span>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}

            {/* ═══ LEADERBOARD TAB ═══ */}
            {tab === 'leaderboard' && (
              <motion.div key="leaderboard" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500"><Trophy className="h-6 w-6 text-white" /></div>
                    <div><h2 className="text-xl font-bold text-white">DGP Leaderboard</h2><p className="text-xs text-white/40">{wallet?.quarter ?? 'Current'} quarter rankings</p></div>
                  </div>
                </div>

                {/* Podium */}
                {leaderboard.length >= 3 && (
                  <div className="flex items-end justify-center gap-4 py-4">
                    {/* 2nd Place */}
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="flex w-28 flex-col items-center">
                      <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-slate-400 bg-gradient-to-br from-slate-300/15 to-slate-500/10 text-lg font-bold text-slate-300">
                        {leaderboard[1]?.name?.[0] ?? '?'}
                      </div>
                      <Medal className="mt-1 h-5 w-5 text-slate-300" />
                      <p className="mt-1 max-w-full truncate text-xs font-semibold text-white">{leaderboard[1]?.name}</p>
                      <p className="text-xs font-bold text-violet-300">{leaderboard[1]?.totalDgp?.toLocaleString()}</p>
                      <div className="mt-1 h-16 w-full rounded-t-xl bg-gradient-to-b from-slate-400/15 to-slate-500/5" />
                    </motion.div>

                    {/* 1st Place */}
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="flex w-32 flex-col items-center">
                      <div className="flex h-18 w-18 items-center justify-center rounded-full border-2 border-amber-400 bg-gradient-to-br from-amber-400/20 to-amber-600/10 text-2xl font-bold text-amber-300 shadow-[0_0_30px_rgba(251,191,36,0.2)]">
                        {leaderboard[0]?.name?.[0] ?? '?'}
                      </div>
                      <Crown className="mt-1 h-6 w-6 text-amber-400" />
                      <p className="mt-1 max-w-full truncate text-sm font-bold text-white">{leaderboard[0]?.name}</p>
                      <p className="text-sm font-bold text-violet-300">{leaderboard[0]?.totalDgp?.toLocaleString()}</p>
                      <div className="mt-1 h-24 w-full rounded-t-xl bg-gradient-to-b from-amber-400/15 to-amber-500/5" />
                    </motion.div>

                    {/* 3rd Place */}
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="flex w-28 flex-col items-center">
                      <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-amber-600 bg-gradient-to-br from-amber-700/15 to-amber-800/10 text-lg font-bold text-amber-600">
                        {leaderboard[2]?.name?.[0] ?? '?'}
                      </div>
                      <Medal className="mt-1 h-5 w-5 text-amber-600" />
                      <p className="mt-1 max-w-full truncate text-xs font-semibold text-white">{leaderboard[2]?.name}</p>
                      <p className="text-xs font-bold text-violet-300">{leaderboard[2]?.totalDgp?.toLocaleString()}</p>
                      <div className="mt-1 h-12 w-full rounded-t-xl bg-gradient-to-b from-amber-700/15 to-amber-800/5" />
                    </motion.div>
                  </div>
                )}

                {/* Full List */}
                <div className={cardClass}>
                  <div className="space-y-1">
                    {leaderboard.map((h, i) => {
                      const isMe = h.userId === session?.user?.id
                      return (
                        <motion.div key={h.userId} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.02 }}
                          className={`flex items-center gap-3 rounded-[1.1rem] px-4 py-3 ${isMe ? 'border border-violet-500/25 bg-violet-500/8' : 'border border-transparent hover:bg-white/[0.03]'}`}
                        >
                          <span className="w-8 text-center text-sm font-bold text-white/40">
                            {i === 0 ? <Crown className="mx-auto h-5 w-5 text-amber-400" /> : i === 1 ? <Medal className="mx-auto h-4 w-4 text-slate-300" /> : i === 2 ? <Medal className="mx-auto h-4 w-4 text-amber-600" /> : `#${i + 1}`}
                          </span>
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-500/15 to-fuchsia-500/10 text-sm font-bold text-white/70">{h.name?.[0] ?? '?'}</div>
                          <div className="min-w-0 flex-1">
                            <p className={`truncate text-sm font-semibold ${isMe ? 'text-violet-200' : 'text-white'}`}>{h.name} {isMe && <span className="ml-1 text-[10px] text-violet-400">(You)</span>}</p>
                          </div>
                          <p className="text-sm font-bold tabular-nums text-violet-300">{h.totalDgp?.toLocaleString()} <span className="text-[10px] text-white/25">DGP</span></p>
                        </motion.div>
                      )
                    })}
                  </div>
                  {!leaderboard.length && <p className="py-8 text-center text-sm text-white/40">Leaderboard data not available yet</p>}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>
    </div>
  )
}

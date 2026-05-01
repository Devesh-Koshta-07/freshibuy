'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useSession } from 'next-auth/react'
import Link from 'next/link'
import {
  ArrowLeft, Banknote, Calendar, ChevronDown, Coins, Globe2,
  Hexagon, Loader2, Lock, PieChart, Sparkles, TrendingUp, Wallet,
} from 'lucide-react'
import Nav from '@/components/Nav'

type DividendEntry = { _id: string; quarter: string; amount: number; dgpSnapshot: number; poolTotal: number; paidAt?: string; status: string }
type DividendSummary = { totalEarned: number; currentQuarter: string; currentDgp: number; nextPayoutDate: string; poolSize: number; userShare: number }

const cardClass = 'relative overflow-hidden rounded-[1.75rem] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(28,43,28,0.96)_0%,rgba(15,26,15,0.98)_100%)] p-6 shadow-[0_24px_70px_-56px_rgba(0,0,0,0.45)] backdrop-blur-2xl'
const money = (v: number) => `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v)}`

export default function DividendsPage() {
  const { data: session, status } = useSession()
  const [history, setHistory] = useState<DividendEntry[]>([])
  const [summary, setSummary] = useState<DividendSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [showHistory, setShowHistory] = useState(true)

  const navUser = session?.user ? { ...session.user, _id: session.user.id, role: session.user.role as any } : null

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [dRes, wRes] = await Promise.all([
        fetch('/api/pulse/dividends', { credentials: 'include' }).then(r => r.json()).catch(() => ({ history: [], summary: null })),
        fetch('/api/pulse/wallet', { credentials: 'include' }).then(r => r.json()).catch(() => null),
      ])
      setHistory(dRes.history ?? [])
      const s = dRes.summary ?? {}
      if (wRes && !wRes.message) {
        s.currentDgp = wRes.totalDgp ?? 0
        s.currentQuarter = wRes.quarter ?? 'Q2-2026'
      }
      if (s.totalEarned !== undefined) setSummary(s)
    } catch { /* ignore */ }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { if (status === 'authenticated') void load() }, [status, load])

  if (status === 'loading') return <div className="flex min-h-screen items-center justify-center bg-[var(--freshiby-bg)]"><Loader2 className="h-10 w-10 animate-spin text-violet-400" /></div>
  if (status === 'unauthenticated') return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--freshiby-bg)] px-4 text-center">
      <Lock className="h-12 w-12 text-emerald-400/40" />
      <p className="mt-4 text-lg font-bold text-white">Sign in to view dividends</p>
      <Link href="/signin" className="mt-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 px-8 py-3 text-sm font-bold text-white shadow-lg hover:opacity-90">Sign In</Link>
    </div>
  )

  return (
    <div className="min-h-screen bg-[var(--freshiby-bg)]">
      <Nav user={navUser} />
      <div className="mx-auto max-w-4xl px-4 py-8 md:px-6 md:py-12">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <Link href="/pulse" className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/40 transition hover:text-white/70"><ArrowLeft className="h-3.5 w-3.5" /> Back to PULSE</Link>
          <div className="mt-4 flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 shadow-[0_18px_40px_-18px_rgba(34,197,94,0.5)]"><Coins className="h-7 w-7 text-white" /></div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-white">Commerce <span className="bg-gradient-to-r from-emerald-400 to-green-400 bg-clip-text text-transparent">Dividends</span></h1>
              <p className="mt-0.5 text-sm text-white/40">Earn real money from the platform&apos;s commerce pool</p>
            </div>
          </div>
        </motion.div>

        {loading ? <div className="flex items-center justify-center py-24"><Loader2 className="h-10 w-10 animate-spin text-violet-400" /></div> : (
          <div className="space-y-6">
            {/* Stats Row */}
            <div className="grid gap-4 sm:grid-cols-3">
              <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className={`${cardClass} border-emerald-500/20`}>
                <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 30% 0%, rgba(34,197,94,0.2), transparent 50%)' }} />
                <div className="relative">
                  <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/35">Total Earned</p>
                  <p className="mt-1 text-3xl font-extrabold tracking-[-0.03em] text-emerald-300">{money(summary?.totalEarned ?? 0)}</p>
                  <p className="mt-2 text-[11px] text-white/35">Lifetime dividend earnings</p>
                </div>
              </motion.div>

              <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.05 }} className={`${cardClass} border-violet-500/15`}>
                <div className="relative">
                  <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/35">Your DGP</p>
                  <p className="mt-1 text-3xl font-extrabold tracking-[-0.03em] text-white">{summary?.currentDgp?.toLocaleString('en-IN') ?? '0'}</p>
                  <p className="mt-2 text-[11px] text-white/35"><Sparkles className="mr-1 inline h-3 w-3 text-violet-400" />{summary?.currentQuarter ?? 'Q2-2026'}</p>
                </div>
              </motion.div>

              <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }} className={`${cardClass} border-amber-500/15`}>
                <div className="relative">
                  <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/35">Your Share</p>
                  <p className="mt-1 text-3xl font-extrabold tracking-[-0.03em] text-amber-300">{((summary?.userShare ?? 0) * 100).toFixed(2)}%</p>
                  <p className="mt-2 text-[11px] text-white/35">Of {money(summary?.poolSize ?? 0)} pool</p>
                </div>
              </motion.div>
            </div>

            {/* How Dividends Work */}
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className={cardClass}>
              <h3 className="flex items-center gap-2 text-lg font-bold text-white"><PieChart className="h-5 w-5 text-emerald-400" /> How Commerce Dividends Work</h3>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {[
                  { icon: Banknote, color: 'from-emerald-500 to-green-600', title: 'Pool Fills', desc: 'A percentage of every transaction on Freshiby flows into the Commerce Pool' },
                  { icon: Hexagon, color: 'from-violet-500 to-fuchsia-600', title: 'DGP Weighted', desc: 'Your share is proportional to your DGP relative to all holders' },
                  { icon: Calendar, color: 'from-amber-500 to-orange-600', title: 'Quarterly Payout', desc: 'Dividends are calculated and paid out every quarter automatically' },
                ].map((s, i) => (
                  <motion.div key={s.title} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.05 }}
                    className="rounded-2xl border border-white/6 bg-white/[0.02] p-4"
                  >
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${s.color} shadow-lg`}><s.icon className="h-5 w-5 text-white" /></div>
                    <h4 className="mt-3 text-sm font-bold text-white">{s.title}</h4>
                    <p className="mt-1 text-[11px] leading-relaxed text-white/40">{s.desc}</p>
                  </motion.div>
                ))}
              </div>
            </motion.div>

            {/* Next Payout */}
            {summary?.nextPayoutDate && (
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
                className="flex items-center gap-4 rounded-2xl border border-emerald-500/15 bg-emerald-500/5 p-5"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-green-600"><Wallet className="h-6 w-6 text-white" /></div>
                <div>
                  <p className="text-sm font-bold text-emerald-300">Next Payout: {new Date(summary.nextPayoutDate).toLocaleDateString('en-IN', { month: 'long', day: 'numeric', year: 'numeric' })}</p>
                  <p className="text-xs text-white/40">Based on your current {summary.currentDgp?.toLocaleString()} DGP and {((summary.userShare ?? 0) * 100).toFixed(2)}% pool share</p>
                </div>
              </motion.div>
            )}

            {/* History */}
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className={cardClass}>
              <button onClick={() => setShowHistory(s => !s)} className="flex w-full items-center justify-between">
                <h3 className="flex items-center gap-2 text-lg font-bold text-white"><TrendingUp className="h-5 w-5 text-violet-400" /> Payout History</h3>
                <ChevronDown className={`h-5 w-5 text-white/40 transition ${showHistory ? 'rotate-180' : ''}`} />
              </button>
              {showHistory && (
                <div className="mt-4 space-y-2">
                  {!history.length ? (
                    <div className="py-8 text-center"><Globe2 className="mx-auto h-8 w-8 text-white/15" /><p className="mt-2 text-sm text-white/40">No payouts yet — keep earning DGP!</p></div>
                  ) : history.map((h, i) => (
                    <motion.div key={h._id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.02 }}
                      className="flex items-center gap-3 rounded-xl border border-white/6 bg-white/[0.02] px-4 py-3"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12"><Coins className="h-4 w-4 text-emerald-300" /></div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-white">{h.quarter}</p>
                        <p className="text-[10px] text-white/35">DGP at snapshot: {h.dgpSnapshot?.toLocaleString()} · Pool: {money(h.poolTotal)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-emerald-300">{money(h.amount)}</p>
                        <p className={`text-[9px] font-bold ${h.status === 'paid' ? 'text-green-400' : 'text-amber-300'}`}>{h.status}</p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </div>
    </div>
  )
}

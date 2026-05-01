'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useSession } from 'next-auth/react'
import Link from 'next/link'
import {
  ArrowLeft, Award, ChevronUp, Clock, Coins, Gift, Hexagon,
  Loader2, Lock, MessageCircle, ShoppingBag, Sparkles, Star,
  Target, TrendingUp, Users, Zap,
} from 'lucide-react'
import Nav from '@/components/Nav'

type RewardEntry = {
  _id: string
  action: string
  dgpEarned: number
  categoryPath?: string
  createdAt: string
  details?: string
}

type RewardSummary = {
  totalDgp: number
  lifetimeDgp: number
  quarter: string
  breakdown: { action: string; total: number; count: number }[]
}

const cardClass = 'relative overflow-hidden rounded-[1.75rem] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(28,43,28,0.96)_0%,rgba(15,26,15,0.98)_100%)] p-6 shadow-[0_24px_70px_-56px_rgba(0,0,0,0.45)] backdrop-blur-2xl'

const ACTION_META: Record<string, { icon: typeof Zap; color: string; label: string }> = {
  demand_submit: { icon: Target, color: 'from-violet-500 to-violet-600', label: 'Demand Submitted' },
  demand_upvote: { icon: ChevronUp, color: 'from-blue-500 to-blue-600', label: 'Upvoted Demand' },
  demand_received_upvote: { icon: Star, color: 'from-amber-400 to-amber-600', label: 'Received Upvote' },
  cluster_formed: { icon: Users, color: 'from-fuchsia-500 to-pink-600', label: 'Cluster Formed' },
  cluster_won: { icon: Award, color: 'from-emerald-500 to-green-600', label: 'Cluster Won' },
  order_fulfilled: { icon: ShoppingBag, color: 'from-green-500 to-green-600', label: 'Order Fulfilled' },
  referral: { icon: Gift, color: 'from-pink-500 to-rose-600', label: 'Referral Bonus' },
  review: { icon: MessageCircle, color: 'from-cyan-500 to-cyan-600', label: 'Review Submitted' },
  preorder: { icon: Clock, color: 'from-orange-500 to-orange-600', label: 'Pre-order Placed' },
  dividend_payout: { icon: Coins, color: 'from-emerald-400 to-emerald-600', label: 'Dividend Payout' },
}

const DGP_RULES = [
  { action: 'Submit Demand Request', points: 40, icon: Target, desc: 'Post what you want to the community' },
  { action: 'Upvote a Request', points: 5, icon: ChevronUp, desc: 'Signal support for others\u0027 demands' },
  { action: 'Receive an Upvote', points: 8, icon: Star, desc: 'Your request resonated with others' },
  { action: 'Cluster Auto-Forms', points: 60, icon: Users, desc: 'Enough signals triggered a supply cell' },
  { action: 'Cluster Won by Seller', points: 25, icon: Award, desc: 'A seller committed to your cluster' },
  { action: 'Order Fulfilled', points: 30, icon: ShoppingBag, desc: 'Successfully received your order' },
  { action: 'Pre-order Placed', points: 15, icon: Clock, desc: 'Committed via advance pre-order' },
  { action: 'Review Submitted', points: 10, icon: MessageCircle, desc: 'Rated a seller or product' },
]

export default function RewardsPage() {
  const { data: session, status } = useSession()
  const [entries, setEntries] = useState<RewardEntry[]>([])
  const [summary, setSummary] = useState<RewardSummary | null>(null)
  const [loading, setLoading] = useState(true)

  const navUser = session?.user ? { ...session.user, _id: session.user.id, role: session.user.role as any } : null

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [eRes, sRes] = await Promise.all([
        fetch('/api/pulse/wallet/activity', { credentials: 'include' }).then(r => r.json()).catch(() => ({ entries: [] })),
        fetch('/api/pulse/wallet', { credentials: 'include' }).then(r => r.json()).catch(() => null),
      ])
      setEntries(eRes.entries ?? [])
      if (sRes && !sRes.message) setSummary(sRes)
    } catch { /* ignore */ }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { if (status === 'authenticated') void load() }, [status, load])

  if (status === 'loading') return <div className="flex min-h-screen items-center justify-center bg-[var(--freshiby-bg)]"><Loader2 className="h-10 w-10 animate-spin text-violet-400" /></div>
  if (status === 'unauthenticated') return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--freshiby-bg)] px-4 text-center">
      <Lock className="h-12 w-12 text-violet-400/40" />
      <p className="mt-4 text-lg font-bold text-white">Sign in to view rewards</p>
      <Link href="/signin" className="mt-6 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-600 px-8 py-3 text-sm font-bold text-white shadow-lg hover:opacity-90">Sign In</Link>
    </div>
  )

  const timeAgo = (d: string) => {
    const mins = Math.floor((Date.now() - new Date(d).getTime()) / 60000)
    if (mins < 60) return `${mins}m ago`
    const hrs = Math.floor(mins / 60)
    if (hrs < 24) return `${hrs}h ago`
    return `${Math.floor(hrs / 24)}d ago`
  }

  return (
    <div className="min-h-screen bg-[var(--freshiby-bg)]">
      <Nav user={navUser} />
      <div className="mx-auto max-w-4xl px-4 py-8 md:px-6 md:py-12">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <Link href="/pulse" className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/40 transition hover:text-white/70"><ArrowLeft className="h-3.5 w-3.5" /> Back to PULSE</Link>
          <div className="mt-4 flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-[0_18px_40px_-18px_rgba(139,92,246,0.5)]"><Hexagon className="h-7 w-7 text-white" /></div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-white">Demand Genome <span className="bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">Rewards</span></h1>
              <p className="mt-0.5 text-sm text-white/40">Every action earns DGP — here&apos;s your history</p>
            </div>
          </div>
        </motion.div>

        {loading ? <div className="flex items-center justify-center py-24"><Loader2 className="h-10 w-10 animate-spin text-violet-400" /></div> : (
          <div className="space-y-6">
            {/* Balance Card */}
            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className={`${cardClass} border-violet-500/20`}>
              <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 20% 0%, rgba(139,92,246,0.2), transparent 50%)' }} />
              <div className="relative flex flex-wrap items-center gap-6">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/35">Current DGP</p>
                  <p className="mt-1 text-4xl font-extrabold tracking-[-0.04em] text-white">{summary?.totalDgp?.toLocaleString('en-IN') ?? '0'}</p>
                  <p className="mt-1 text-[11px] text-white/35"><Sparkles className="mr-1 inline h-3 w-3 text-violet-400" />Lifetime: {summary?.lifetimeDgp?.toLocaleString('en-IN') ?? '0'} · {summary?.quarter ?? 'Q2-2026'}</p>
                </div>
              </div>
            </motion.div>

            {/* How You Earn */}
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className={cardClass}>
              <h3 className="flex items-center gap-2 text-lg font-bold text-white"><TrendingUp className="h-5 w-5 text-emerald-400" /> How You Earn DGP</h3>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {DGP_RULES.map((r, i) => (
                  <motion.div key={r.action} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.03 }}
                    className="flex items-center gap-3 rounded-xl border border-white/6 bg-white/[0.02] p-3 transition hover:bg-white/[0.04]"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/12"><r.icon className="h-4 w-4 text-violet-300" /></div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white">{r.action}</p>
                      <p className="text-[10px] text-white/35">{r.desc}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold text-emerald-300">+{r.points}</span>
                  </motion.div>
                ))}
              </div>
            </motion.div>

            {/* Activity Feed */}
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className={cardClass}>
              <h3 className="flex items-center gap-2 text-lg font-bold text-white"><Zap className="h-5 w-5 text-amber-400" /> Reward Activity</h3>
              {!entries.length ? (
                <div className="mt-6 text-center"><Hexagon className="mx-auto h-10 w-10 text-white/15" /><p className="mt-3 text-sm text-white/40">No activity yet — submit your first demand request!</p></div>
              ) : (
                <div className="mt-4 space-y-2">
                  {entries.slice(0, 30).map((e, i) => {
                    const meta = ACTION_META[e.action] || { icon: Zap, color: 'from-white/20 to-white/10', label: e.action }
                    const Icon = meta.icon
                    return (
                      <motion.div key={e._id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.02 }}
                        className="flex items-center gap-3 rounded-xl border border-white/6 bg-white/[0.02] px-4 py-3"
                      >
                        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${meta.color} shadow-sm`}><Icon className="h-4 w-4 text-white" /></div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-white">{meta.label}</p>
                          <p className="text-[10px] text-white/35">{e.details || (e.categoryPath ? e.categoryPath.replace(/^grocery\//, '') : '')} · {timeAgo(e.createdAt)}</p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${e.dgpEarned >= 0 ? 'bg-emerald-500/12 text-emerald-300' : 'bg-red-500/12 text-red-300'}`}>{e.dgpEarned >= 0 ? '+' : ''}{e.dgpEarned} DGP</span>
                      </motion.div>
                    )
                  })}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </div>
    </div>
  )
}

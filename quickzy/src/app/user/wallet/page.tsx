'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft,
  Award,
  ChevronDown,
  CreditCard,
  Crown,
  Gift,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Timer,
  TrendingUp,
  Trophy,
  Wallet,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useSession } from 'next-auth/react'
import Nav from '@/components/Nav'
import PulseWalletTab from '@/components/PulseWalletTab'

const cardClass =
  'relative overflow-hidden rounded-[1.75rem] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(28,43,28,0.96)_0%,rgba(15,26,15,0.98)_100%)] p-6 shadow-[0_24px_70px_-56px_rgba(0,0,0,0.45)] backdrop-blur-2xl'

type Transaction = {
  _id?: string
  type: 'credit' | 'debit'
  amount: number
  reason: string
  createdAt: string
  expiresAt?: string
}

type WalletData = {
  balance: number
  transactions: Transaction[]
  total: number
  page: number
  pages: number
}

const achievements = [
  {
    id: 'first_request',
    icon: Sparkles,
    label: 'Requester',
    desc: 'First demand request submitted',
    reward: 5,
    accent: 'from-violet-500 to-fuchsia-500',
  },
  {
    id: 'trending_setter',
    icon: TrendingUp,
    label: 'Trending Setter',
    desc: 'Your request reached 25 upvotes',
    reward: 15,
    accent: 'from-blue-500 to-cyan-500',
  },
  {
    id: 'demand_scout',
    icon: Trophy,
    label: 'Demand Scout',
    desc: 'Your request was listed (product went live)',
    reward: 25,
    accent: 'from-amber-500 to-orange-500',
  },
  {
    id: 'trend_oracle',
    icon: Star,
    label: 'Trend Oracle',
    desc: 'Request ordered by 10+ users',
    reward: 50,
    accent: 'from-emerald-500 to-green-500',
  },
  {
    id: 'city_oracle',
    icon: Crown,
    label: 'City Oracle',
    desc: 'Top requester in your city (weekly)',
    reward: 100,
    accent: 'from-rose-500 to-pink-500',
  },
  {
    id: 'connector',
    icon: Gift,
    label: 'Connector',
    desc: 'Referral: new user joined via your link',
    reward: 30,
    accent: 'from-indigo-500 to-purple-500',
  },
] as const

const money = (v: number) =>
  `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(v)}`

const formatDate = (d: string) =>
  new Date(d).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

const daysUntil = (d?: string) => {
  if (!d) return null
  const diff = Math.ceil((new Date(d).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
  return diff > 0 ? diff : null
}

export default function WalletPage() {
  const [data, setData] = useState<WalletData | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState<'all' | 'credit' | 'debit'>('all')
  const [showAchievements, setShowAchievements] = useState(true)
  const [activeTab, setActiveTab] = useState<'credits' | 'pulse'>('credits')

  const { data: session } = useSession()
  const navUser = session?.user ? { 
    ...session.user, 
    _id: session.user.id,
    role: session.user.role as any
  } : null

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/wallet/history?page=${page}&limit=20`, {
        credentials: 'include',
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.message || 'Failed to load wallet')
      setData(json)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load wallet')
    } finally {
      setLoading(false)
    }
  }, [page])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const filteredTransactions = (data?.transactions ?? []).filter(
    (t) => filter === 'all' || t.type === filter,
  )

  // Count achievements earned from transaction reasons
  const earnedAchievements = new Set(
    (data?.transactions ?? [])
      .filter((t) => t.type === 'credit')
      .map((t) => t.reason.toLowerCase())
      .flatMap((r) => {
        if (r.includes('first request') || r.includes('requester')) return ['first_request']
        if (r.includes('trending') || r.includes('25 upvote')) return ['trending_setter']
        if (r.includes('demand scout') || r.includes('listed') || r.includes('fulfilled'))
          return ['demand_scout']
        if (r.includes('oracle') && r.includes('10')) return ['trend_oracle']
        if (r.includes('city oracle') || r.includes('top requester')) return ['city_oracle']
        if (r.includes('referral') || r.includes('connector')) return ['connector']
        return []
      }),
  )

  if (loading && !data) {
    return (
      <div className="freshiby-luxe-page flex min-h-screen items-center justify-center pt-24">
        <Loader2 className="h-10 w-10 animate-spin text-emerald-400" />
      </div>
    )
  }

  return (
    <>
      <Nav user={navUser as any} />
      <div className="freshiby-luxe-page min-h-screen px-4 pb-20 pt-24 sm:px-6">
        <div className="mx-auto max-w-4xl space-y-8">
        {/* Header */}
        <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/6 px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-white shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to dashboard
          </Link>

          <h1 className="mt-6 text-4xl font-extrabold tracking-[-0.04em] text-white sm:text-5xl">
            Wallet
          </h1>
          <p className="mt-3 text-sm leading-7 text-[var(--freshiby-text-muted)]">
            Earn credits and Demand Genome Points by requesting products and shaping demand.
          </p>

          {/* Tab Switcher */}
          <div className="mt-5 inline-flex rounded-xl border border-white/10 bg-white/5 p-1">
            {(['credits', 'pulse'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`rounded-lg px-5 py-2.5 text-sm font-semibold capitalize transition ${
                  activeTab === tab
                    ? tab === 'pulse'
                      ? 'bg-gradient-to-r from-violet-500 to-fuchsia-600 text-white shadow-sm'
                      : 'bg-white text-[#0b1110] shadow-sm'
                    : 'text-white/50 hover:text-white/70'
                }`}
              >
                {tab === 'pulse' ? '⬡ PULSE DGP' : '💳 Credits'}
              </button>
            ))}
          </div>
        </motion.header>

        {activeTab === 'pulse' ? (
          <PulseWalletTab />
        ) : (
        <>

        {/* Balance Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.08 }}
          className={`${cardClass} border-emerald-500/20`}
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 20% 0%, rgba(34,197,94,0.2), transparent 50%), radial-gradient(circle at 80% 100%, rgba(245,114,10,0.12), transparent 50%)',
            }}
          />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 shadow-[0_18px_40px_-20px_rgba(34,197,94,0.5)]">
                  <Wallet className="h-7 w-7 text-white" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-white/45">
                    Available Balance
                  </p>
                  <motion.p
                    key={data?.balance}
                    initial={{ y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    className="text-4xl font-extrabold tracking-[-0.04em] text-white"
                  >
                    {money(data?.balance ?? 0)}
                  </motion.p>
                </div>
              </div>
              <p className="mt-3 text-xs text-white/40">
                Platform credits · Non-transferable · Standard credits expire in 90 days
              </p>
            </div>

            <div className="flex gap-3">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 px-5 py-3 text-sm font-semibold text-white shadow-[0_18px_40px_-20px_rgba(34,197,94,0.5)] transition hover:-translate-y-0.5"
              >
                <CreditCard className="h-4 w-4" />
                Use at Checkout
              </Link>
              <button
                onClick={() => void loadData()}
                className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-white/70 transition hover:bg-white/10"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
          </div>
        </motion.div>

        {/* Achievements */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.14 }}
          className={cardClass}
        >
          <button
            type="button"
            onClick={() => setShowAchievements((s) => !s)}
            className="flex w-full items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-400" />
              <h2 className="text-lg font-bold text-white">Achievements & Rewards</h2>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                {earnedAchievements.size}/{achievements.length}
              </span>
            </div>
            <ChevronDown
              className={`h-5 w-5 text-white/40 transition-transform ${showAchievements ? 'rotate-180' : ''}`}
            />
          </button>

          <AnimatePresence>
            {showAchievements && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.3 }}
                className="overflow-hidden"
              >
                <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {achievements.map((ach) => {
                    const earned = earnedAchievements.has(ach.id)
                    const Icon = ach.icon
                    return (
                      <div
                        key={ach.id}
                        className={`rounded-[1.25rem] border p-4 transition ${
                          earned
                            ? 'border-emerald-500/25 bg-emerald-500/8'
                            : 'border-white/8 bg-white/[0.03] opacity-60'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${ach.accent} ${earned ? '' : 'grayscale'}`}
                          >
                            <Icon className="h-5 w-5 text-white" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-bold text-white">{ach.label}</p>
                              {earned && (
                                <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                                  ✓
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-white/45">{ach.desc}</p>
                            <p className="mt-1.5 text-xs font-semibold text-amber-300">
                              +{money(ach.reward)} credits
                            </p>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>

        {/* Transaction History */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className={cardClass}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-bold text-white">Transaction History</h2>
            <div className="inline-flex rounded-xl border border-white/10 bg-white/5 p-1">
              {(['all', 'credit', 'debit'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                    filter === f
                      ? 'bg-white text-[#0b1110] shadow-sm'
                      : 'text-white/50 hover:text-white/70'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 space-y-2">
            {filteredTransactions.length === 0 ? (
              <div className="rounded-[1.25rem] border border-dashed border-white/10 bg-white/[0.02] py-12 text-center">
                <Wallet className="mx-auto h-10 w-10 text-white/20" />
                <p className="mt-3 text-sm font-semibold text-white/40">No transactions yet</p>
                <p className="mt-1 text-xs text-white/25">
                  Submit a demand request to start earning credits!
                </p>
              </div>
            ) : (
              filteredTransactions.map((tx, i) => {
                const expiryDays = daysUntil(tx.expiresAt)
                return (
                  <motion.div
                    key={tx._id ?? `tx-${i}`}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.03 }}
                    className="flex items-center gap-4 rounded-[1.25rem] border border-white/8 bg-white/[0.03] px-4 py-3 transition hover:bg-white/[0.05]"
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        tx.type === 'credit'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-rose-500/15 text-rose-400'
                      }`}
                    >
                      {tx.type === 'credit' ? (
                        <Plus className="h-4 w-4" />
                      ) : (
                        <Minus className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">{tx.reason}</p>
                      <p className="mt-0.5 text-xs text-white/35">{formatDate(tx.createdAt)}</p>
                    </div>
                    <div className="text-right">
                      <p
                        className={`text-sm font-bold tabular-nums ${tx.type === 'credit' ? 'text-emerald-400' : 'text-rose-400'}`}
                      >
                        {tx.type === 'credit' ? '+' : '-'}
                        {money(tx.amount)}
                      </p>
                      {expiryDays && (
                        <p className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-amber-300/70">
                          <Timer className="h-3 w-3" />
                          {expiryDays}d left
                        </p>
                      )}
                    </div>
                  </motion.div>
                )
              })
            )}
          </div>

          {/* Pagination */}
          {data && data.pages > 1 && (
            <div className="mt-5 flex items-center justify-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-white/60 transition hover:bg-white/10 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="px-3 text-xs tabular-nums text-white/40">
                {page} / {data.pages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(data.pages, p + 1))}
                disabled={page >= data.pages}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-white/60 transition hover:bg-white/10 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </motion.section>
        </>
        )}
      </div>
    </div>
    </>
  )
}

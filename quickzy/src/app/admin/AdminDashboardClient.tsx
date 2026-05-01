'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  ArrowUpRight,
  BarChart3,
  Bell,
  Coins,
  FileText,
  Gavel,
  ListPlus,
  Loader2,
  Package,
  ShoppingBag,
  Store,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import toast from 'react-hot-toast'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import AdminNotifications from '@/components/admin/AdminNotifications'
import StockThisWidget from '@/components/admin/StockThisWidget'
import SellerBidDashboard from '@/components/SellerBidDashboard'

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

type AdminStats = {
  totalProducts: number
  pendingOrders: number
  completedOrders: number
  totalRevenue: number
  pendingListings: number
}

type EarningsSnapshot = {
  totalRevenue?: number
  totalOrders?: number
  codRevenue?: number
  onlineRevenue?: number
}

type EarningsResponse = {
  periods?: {
    today?: EarningsSnapshot
    sevenDays?: EarningsSnapshot
    thirtyDays?: EarningsSnapshot
    lifetime?: EarningsSnapshot
  }
  dailyBreakdown?: Array<{
    date: string
    revenue: number
    orders: number
    cod: number
    online: number
  }>
}

type WalletTransaction = {
  _id?: string
  type: 'credit' | 'debit'
  amount: number
  reason: string
  createdAt: string
}

type WalletHistoryResponse = {
  balance?: number
  transactions?: WalletTransaction[]
}

type ListingHistoryItem = {
  _id: string
  productName: string
  category: string
  status: 'pending' | 'approved' | 'rejected' | 'revision'
  submittedAt: string
  requestedQuantity?: number
}

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value)

const compactDate = (value: string) =>
  new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  })

const compactDateTime = (value: string) =>
  new Date(value).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })

const STAT_ACCENTS = [
  'from-emerald-500 to-green-500',
  'from-amber-500 to-orange-500',
  'from-sky-500 to-cyan-500',
  'from-violet-500 to-fuchsia-500',
  'from-[#0f766e] to-[#14b8a6]',
] as const

export default function AdminDashboardClient() {
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [earnings, setEarnings] = useState<EarningsResponse | null>(null)
  const [wallet, setWallet] = useState<WalletHistoryResponse | null>(null)
  const [listingHistory, setListingHistory] = useState<ListingHistoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'overview' | 'notifications' | 'pulse'>('overview')

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const [statsRes, earningsRes, walletRes, listingsRes] = await Promise.all([
          fetch('/api/admin/dashboard-stats', { credentials: 'include' }),
          fetch('/api/admin/earnings', { credentials: 'include' }),
          fetch('/api/wallet/history?limit=6', { credentials: 'include' }),
          fetch('/api/listing-request/submit', { credentials: 'include', cache: 'no-store' }),
        ])

        const [statsData, earningsData, walletData, listingsData] = await Promise.all([
          statsRes.json().catch(() => null),
          earningsRes.json().catch(() => null),
          walletRes.json().catch(() => null),
          listingsRes.json().catch(() => null),
        ])

        if (!statsRes.ok) throw new Error(statsData?.message || 'Failed to load store stats')
        if (!earningsRes.ok) throw new Error(earningsData?.error || 'Failed to load earnings graph')
        if (!walletRes.ok) throw new Error(walletData?.message || 'Failed to load wallet history')
        if (!listingsRes.ok) throw new Error(listingsData?.message || 'Failed to load listing history')

        setStats(statsData)
        setEarnings(earningsData)
        setWallet(walletData)
        setListingHistory(Array.isArray(listingsData?.items) ? listingsData.items : [])
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to load admin dashboard')
      } finally {
        setLoading(false)
      }
    }

    void load()
  }, [])

  const statCards = [
    {
      label: 'Live products',
      value: Number(stats?.totalProducts ?? 0),
      icon: Package,
      tone: STAT_ACCENTS[0],
    },
    {
      label: 'Pending orders',
      value: Number(stats?.pendingOrders ?? 0),
      icon: ShoppingBag,
      tone: STAT_ACCENTS[1],
    },
    {
      label: 'Completed orders',
      value: Number(stats?.completedOrders ?? 0),
      icon: TrendingUp,
      tone: STAT_ACCENTS[2],
    },
    {
      label: 'Store revenue',
      value: money(Number(stats?.totalRevenue ?? 0)),
      icon: BarChart3,
      tone: STAT_ACCENTS[3],
    },
    {
      label: 'Wallet credits',
      value: money(Number(wallet?.balance ?? 0)),
      icon: Wallet,
      tone: STAT_ACCENTS[4],
    },
  ]

  const quickLinks = [
    { href: '/admin/manage-groceries', icon: Package, label: 'Approved Catalog', desc: 'Stock, pricing, visibility' },
    { href: '/admin/manage-orders', icon: ShoppingBag, label: 'Manage Orders', desc: 'Track active fulfillment' },
    { href: '/admin/listings', icon: ListPlus, label: 'Submit Listing', desc: 'Send stock requests for review' },
    { href: '/admin/demand-feed', icon: TrendingUp, label: 'Demand Signals', desc: 'Follow FreshPulse demand' },
    { href: '/admin/store-profile', icon: Store, label: 'Store Profile', desc: 'Keep delivery radius accurate' },
  ]

  const chartData = useMemo(
    () =>
      (earnings?.dailyBreakdown ?? []).slice(-14).map((entry) => ({
        ...entry,
        shortDate: compactDate(entry.date),
      })),
    [earnings],
  )

  const paymentMix = useMemo(() => {
    const today = earnings?.periods?.today ?? {}
    const week = earnings?.periods?.sevenDays ?? {}
    const month = earnings?.periods?.thirtyDays ?? {}

    return [
      {
        label: 'Today',
        cod: Number(today.codRevenue ?? 0),
        online: Number(today.onlineRevenue ?? 0),
      },
      {
        label: '7 Days',
        cod: Number(week.codRevenue ?? 0),
        online: Number(week.onlineRevenue ?? 0),
      },
      {
        label: '30 Days',
        cod: Number(month.codRevenue ?? 0),
        online: Number(month.onlineRevenue ?? 0),
      },
    ]
  }, [earnings])

  const listingBreakdown = useMemo(
    () => ({
      pending: listingHistory.filter((item) => item.status === 'pending').length,
      revision: listingHistory.filter((item) => item.status === 'revision').length,
      approved: listingHistory.filter((item) => item.status === 'approved').length,
      rejected: listingHistory.filter((item) => item.status === 'rejected').length,
    }),
    [listingHistory],
  )

  const recentWalletTransactions = (wallet?.transactions ?? []).slice(0, 5)
  const recentListings = listingHistory.slice(0, 5)

  return (
    <div className="space-y-8">
      <motion.header
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]"
      >
        <div className={cardClass}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
            STORE DASHBOARD
          </p>
          <h1 className="mt-2 text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] text-[#052614] dark:text-white">
            Run the store with live revenue and review visibility.
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-[#335044] dark:text-white/60">
            Orders, wallet credits, listing reviews, and daily sales are now surfaced together so you can see what the
            store is earning and what still needs action.
          </p>
        </div>

        <div className={cardClass}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                Focus Today
              </p>
              <p className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">
                {money(Number(earnings?.periods?.today?.totalRevenue ?? 0))}
              </p>
              <p className="mt-1 text-sm text-[#335044] dark:text-white/55">
                {Number(earnings?.periods?.today?.totalOrders ?? 0)} delivered order(s) today
              </p>
            </div>
            <div className="grid h-14 w-14 place-items-center rounded-[1.4rem] bg-gradient-to-br from-emerald-500 to-green-500 text-white shadow-[0_18px_40px_-22px_rgba(16,185,129,0.55)]">
              <Coins className="h-6 w-6" />
            </div>
          </div>

          <div className="mt-5 flex rounded-2xl border border-white/30 bg-white/40 p-1 dark:border-white/10 dark:bg-white/5">
            {[
              { key: 'overview' as const, icon: BarChart3, label: 'Overview' },
              { key: 'pulse' as const, icon: Gavel, label: 'PULSE Bids' },
              { key: 'notifications' as const, icon: Bell, label: 'Notifications' },
            ].map(({ key, icon: Icon, label }) => (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                  activeTab === key
                    ? 'bg-white/85 text-[#052614] shadow-sm dark:bg-white/10 dark:text-white'
                    : 'text-[#6b8176] hover:text-[#335044] dark:text-white/40 dark:hover:text-white/60'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
        </div>
      </motion.header>

      {activeTab === 'overview' ? (
        <>
          {loading ? (
            <div className="flex min-h-[40vh] items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                {statCards.map((stat, index) => (
                  <motion.div
                    key={stat.label}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className={cardClass}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6b8176] dark:text-white/45">
                          {stat.label}
                        </p>
                        <p className="mt-3 text-2xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                          {typeof stat.value === 'number' ? stat.value.toLocaleString('en-IN') : stat.value}
                        </p>
                      </div>
                      <div className={`grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br ${stat.tone} text-white shadow-[0_18px_36px_-26px_rgba(0,0,0,0.4)]`}>
                        <stat.icon className="h-5 w-5" />
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                {quickLinks.map((item, index) => (
                  <motion.div
                    key={item.href}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.12 + index * 0.05 }}
                  >
                    <Link
                      href={item.href}
                      className={`${cardClass} group block transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_30px_80px_-50px_rgba(7,26,19,0.65)]`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 text-white shadow-[0_8px_24px_-8px_rgba(16,185,129,0.4)]">
                          <item.icon className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-[#052614] group-hover:text-emerald-700 dark:text-white dark:group-hover:text-emerald-300">
                            {item.label}
                          </h3>
                          <p className="mt-0.5 text-xs text-[#6b8176] dark:text-white/45">{item.desc}</p>
                        </div>
                      </div>
                    </Link>
                  </motion.div>
                ))}
              </div>

              <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
                <section className={cardClass}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                        Sales Trend
                      </p>
                      <h2 className="mt-2 text-xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                        Daily delivered revenue
                      </h2>
                    </div>
                    <div className="rounded-full border border-emerald-200 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-400/20 dark:text-emerald-200">
                      Last 14 days
                    </div>
                  </div>

                  <div className="mt-6 h-[290px]">
                    {chartData.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData}>
                          <defs>
                            <linearGradient id="adminRevenueGradient" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#10b981" stopOpacity={0.38} />
                              <stop offset="95%" stopColor="#10b981" stopOpacity={0.03} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.12} />
                          <XAxis dataKey="shortDate" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} tickFormatter={(value) => `${Math.round(Number(value) / 1000)}k`} />
                          <Tooltip
                            formatter={(value, name) => [
                              name === 'revenue' ? money(Number(value ?? 0)) : Number(value ?? 0),
                              name === 'revenue' ? 'Revenue' : 'Orders',
                            ]}
                          />
                          <Area type="monotone" dataKey="revenue" stroke="#10b981" strokeWidth={3} fill="url(#adminRevenueGradient)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="grid h-full place-items-center rounded-[1.5rem] border border-dashed border-white/30 bg-white/30 text-sm text-[#335044] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/45">
                        Revenue data will appear after delivered orders start landing.
                      </div>
                    )}
                  </div>
                </section>

                <section className={cardClass}>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                      Payment Mix
                    </p>
                    <h2 className="mt-2 text-xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                      COD vs online revenue
                    </h2>
                  </div>

                  <div className="mt-6 h-[290px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={paymentMix}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.12} />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} tickFormatter={(value) => `${Math.round(Number(value) / 1000)}k`} />
                        <Tooltip formatter={(value) => money(Number(value ?? 0))} />
                        <Bar dataKey="cod" stackId="payments" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="online" stackId="payments" fill="#10b981" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>

              <div className="grid gap-6 xl:grid-cols-3">
                <section className={cardClass}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                        Wallet Activity
                      </p>
                      <h2 className="mt-2 text-xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                        Recent credits and debits
                      </h2>
                    </div>
                    <Wallet className="h-5 w-5 text-emerald-600 dark:text-emerald-300" />
                  </div>

                  <div className="mt-5 space-y-3">
                    {recentWalletTransactions.length ? (
                      recentWalletTransactions.map((entry) => (
                        <div
                          key={entry._id ?? `${entry.reason}-${entry.createdAt}`}
                          className="rounded-[1.35rem] border border-white/30 bg-white/45 p-4 dark:border-white/10 dark:bg-white/[0.03]"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-[#052614] dark:text-white">{entry.reason}</p>
                              <p className="mt-1 text-xs text-[#6b8176] dark:text-white/40">
                                {compactDateTime(entry.createdAt)}
                              </p>
                            </div>
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                                entry.type === 'credit'
                                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-200'
                                  : 'bg-red-500/12 text-red-700 dark:text-red-200'
                              }`}
                            >
                              {entry.type === 'credit' ? '+' : '-'}
                              {money(Number(entry.amount ?? 0))}
                            </span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="rounded-[1.35rem] border border-dashed border-white/30 bg-white/30 p-5 text-sm text-[#335044] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/45">
                        Wallet activity will show up here after manual credits, rewards, or redemptions.
                      </div>
                    )}
                  </div>
                </section>

                <section className={cardClass}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                        Listing Pipeline
                      </p>
                      <h2 className="mt-2 text-xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                        Review status at a glance
                      </h2>
                    </div>
                    <FileText className="h-5 w-5 text-amber-600 dark:text-amber-300" />
                  </div>

                  <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                    {[
                      { label: 'Pending review', value: listingBreakdown.pending, tone: 'text-amber-700 dark:text-amber-200' },
                      { label: 'Needs revision', value: listingBreakdown.revision, tone: 'text-sky-700 dark:text-sky-200' },
                      { label: 'Approved', value: listingBreakdown.approved, tone: 'text-emerald-700 dark:text-emerald-200' },
                      { label: 'Rejected', value: listingBreakdown.rejected, tone: 'text-red-700 dark:text-red-200' },
                    ].map((entry) => (
                      <div
                        key={entry.label}
                        className="rounded-[1.35rem] border border-white/30 bg-white/45 px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]"
                      >
                        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/40">
                          {entry.label}
                        </p>
                        <p className={`mt-2 text-2xl font-extrabold ${entry.tone}`}>{entry.value}</p>
                      </div>
                    ))}
                  </div>

                  {recentListings.length ? (
                    <div className="mt-5 space-y-3">
                      {recentListings.map((item) => (
                        <div key={item._id} className="rounded-[1.35rem] border border-white/30 bg-white/45 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-[#052614] dark:text-white">{item.productName}</p>
                              <p className="mt-1 text-xs text-[#6b8176] dark:text-white/40">
                                {item.category}
                                {item.requestedQuantity ? ` • Qty ${item.requestedQuantity}` : ''}
                              </p>
                            </div>
                            <span className="rounded-full bg-white/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#335044] dark:bg-white/10 dark:text-white/70">
                              {item.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </section>

                <section className={cardClass}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                        Performance Snapshot
                      </p>
                      <h2 className="mt-2 text-xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                        The store this week
                      </h2>
                    </div>
                    <TrendingUp className="h-5 w-5 text-violet-600 dark:text-violet-300" />
                  </div>

                  <div className="mt-5 space-y-3">
                    <div className="rounded-[1.35rem] border border-white/30 bg-white/45 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/40">
                        7 day delivered revenue
                      </p>
                      <p className="mt-2 text-2xl font-extrabold text-[#052614] dark:text-white">
                        {money(Number(earnings?.periods?.sevenDays?.totalRevenue ?? 0))}
                      </p>
                    </div>
                    <div className="rounded-[1.35rem] border border-white/30 bg-white/45 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/40">
                        30 day delivered orders
                      </p>
                      <p className="mt-2 text-2xl font-extrabold text-[#052614] dark:text-white">
                        {Number(earnings?.periods?.thirtyDays?.totalOrders ?? 0).toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="rounded-[1.35rem] border border-white/30 bg-white/45 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/40">
                        Lifetime delivered revenue
                      </p>
                      <p className="mt-2 text-2xl font-extrabold text-[#052614] dark:text-white">
                        {money(Number(earnings?.periods?.lifetime?.totalRevenue ?? 0))}
                      </p>
                    </div>
                  </div>
                </section>
              </div>

              {/* AI Stock Suggestions */}
              <StockThisWidget />

              {(stats?.pendingListings ?? 0) > 0 && (
                <div className={`${cardClass} border-amber-200/50 bg-amber-50/40 dark:border-amber-400/15 dark:bg-amber-500/5`}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                      <FileText className="h-5 w-5 text-amber-600" />
                      <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                        You have {stats?.pendingListings} listing request(s) waiting for moderator or super-admin review.
                      </p>
                    </div>
                    <Link
                      href="/admin/listings"
                      className="inline-flex items-center gap-2 rounded-full bg-amber-500/12 px-4 py-2 text-sm font-semibold text-amber-800 transition hover:bg-amber-500/18 dark:text-amber-200"
                    >
                      Open review history
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      ) : activeTab === 'pulse' ? (
        <SellerBidDashboard />
      ) : (
        <AdminNotifications />
      )}
    </div>
  )
}

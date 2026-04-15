'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import {
  IndianRupee,
  TrendingUp,
  CalendarDays,
  Banknote,
  CreditCard,
  Truck,
  Phone,
  RefreshCw,
  Loader2,
} from 'lucide-react'

type Period = 'today' | 'yesterday' | '7days' | '30days' | 'lifetime'

interface PeriodData {
  totalRevenue: number
  totalOrders: number
  codRevenue: number
  onlineRevenue: number
  codOrders: number
  onlineOrders: number
}

interface DailyBreakdown {
  date: string
  revenue: number
  orders: number
  cod: number
  online: number
}

interface CodDeliveryBoy {
  deliveryBoyId: string
  deliveryBoyName: string
  deliveryBoyMobile: string
  totalCodCollected: number
  orderCount: number
}

interface EarningsData {
  periods: Record<string, PeriodData>
  dailyBreakdown: DailyBreakdown[]
  codWithDeliveryBoys: CodDeliveryBoy[]
}

const PERIOD_LABELS: Record<Period, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  '7days': 'Last 7 Days',
  '30days': 'Last 30 Days',
  lifetime: 'Lifetime',
}

const PERIOD_MAP: Record<Period, string> = {
  today: 'today',
  yesterday: 'yesterday',
  '7days': 'sevenDays',
  '30days': 'thirtyDays',
  lifetime: 'lifetime',
}

const money = (amt: number) =>
  `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.max(0, amt))}`

const PIE_COLORS = ['#f97316', '#10b981']

const glass =
  'rounded-[1.85rem] border border-white/35 bg-white/55 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: { value: number; name: string; color: string }[]; label?: string }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-2xl border border-white/30 bg-white/90 px-4 py-3 shadow-xl backdrop-blur-xl dark:border-white/10 dark:bg-[#0f1f18]/95">
      <p className="text-xs font-semibold text-[#335044] dark:text-white/60">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="mt-1 text-sm font-bold" style={{ color: p.color }}>
          {p.name}: {money(p.value)}
        </p>
      ))}
    </div>
  )
}

export default function AdminEarnings() {
  const [data, setData] = useState<EarningsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activePeriod, setActivePeriod] = useState<Period>('today')

  const fetchEarnings = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/earnings', { cache: 'no-store' })
      if (!res.ok) throw new Error('Failed to load earnings')
      const json = await res.json()
      setData(json)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load earnings')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchEarnings()
  }, [fetchEarnings])

  const currentPeriod: PeriodData = data?.periods?.[PERIOD_MAP[activePeriod]] ?? {
    totalRevenue: 0,
    totalOrders: 0,
    codRevenue: 0,
    onlineRevenue: 0,
    codOrders: 0,
    onlineOrders: 0,
  }

  const pieData = [
    { name: 'COD', value: currentPeriod.codRevenue },
    { name: 'Online', value: currentPeriod.onlineRevenue },
  ].filter(d => d.value > 0)

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
          <p className="text-sm font-semibold text-[#335044] dark:text-white/60">Loading earnings analytics...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className={`${glass} flex flex-col items-center justify-center px-8 py-20 text-center`}>
        <p className="text-lg font-bold text-red-600 dark:text-red-400">{error}</p>
        <button onClick={() => void fetchEarnings()} className="mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:bg-emerald-700">
          <RefreshCw className="h-4 w-4" /> Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
            FRESHIBY Revenue
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white sm:text-[2.5rem]">
            Earnings Dashboard
          </h1>
          <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
            Real-time revenue analytics, payment method breakdown, and COD settlement tracking.
          </p>
        </div>
        <button
          onClick={() => void fetchEarnings()}
          className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-800 shadow-sm transition hover:-translate-y-0.5 hover:bg-emerald-500/15 dark:border-emerald-400/20 dark:text-emerald-200"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </motion.div>

      {/* Period Tabs */}
      <div className="inline-flex rounded-2xl border border-white/35 bg-white/55 p-1 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
        {(Object.keys(PERIOD_LABELS) as Period[]).map((period) => (
          <button
            key={period}
            onClick={() => setActivePeriod(period)}
            className={[
              'rounded-xl px-4 py-2 text-xs font-semibold transition-all duration-300',
              activePeriod === period
                ? 'bg-[#072617] text-white shadow-[0_18px_40px_-30px_rgba(7,38,23,0.7)] dark:bg-white dark:text-[#072617]'
                : 'text-[#335044] hover:bg-white/70 dark:text-white/70 dark:hover:bg-white/10',
            ].join(' ')}
          >
            {PERIOD_LABELS[period]}
          </button>
        ))}
      </div>

      {/* Stats Cards */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activePeriod}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.25 }}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className={`${glass} p-5`}>
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-2xl border border-emerald-200 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/20 dark:text-emerald-200">
                <IndianRupee className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">Total Revenue</p>
                <p className="mt-0.5 text-xl font-extrabold tabular-nums text-[#072617] dark:text-white">{money(currentPeriod.totalRevenue)}</p>
              </div>
            </div>
          </div>

          <div className={`${glass} p-5`}>
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-2xl border border-emerald-200 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/20 dark:text-emerald-200">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">Orders</p>
                <p className="mt-0.5 text-xl font-extrabold tabular-nums text-[#072617] dark:text-white">{currentPeriod.totalOrders}</p>
              </div>
            </div>
          </div>

          <div className={`${glass} p-5`}>
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-2xl border border-orange-200 bg-orange-500/12 text-orange-700 dark:border-orange-400/20 dark:text-orange-200">
                <Banknote className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">COD Revenue</p>
                <p className="mt-0.5 text-xl font-extrabold tabular-nums text-[#072617] dark:text-white">{money(currentPeriod.codRevenue)}</p>
                <p className="text-[10px] text-[#6b8176] dark:text-white/40">{currentPeriod.codOrders} orders</p>
              </div>
            </div>
          </div>

          <div className={`${glass} p-5`}>
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-2xl border border-blue-200 bg-blue-500/12 text-blue-700 dark:border-blue-400/20 dark:text-blue-200">
                <CreditCard className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">Online Revenue</p>
                <p className="mt-0.5 text-xl font-extrabold tabular-nums text-[#072617] dark:text-white">{money(currentPeriod.onlineRevenue)}</p>
                <p className="text-[10px] text-[#6b8176] dark:text-white/40">{currentPeriod.onlineOrders} orders</p>
              </div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        {/* Revenue Trend Chart */}
        <div className={`${glass} p-6`}>
          <div className="mb-5 flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
            <h3 className="text-sm font-bold uppercase tracking-[0.2em] text-[#335044] dark:text-white/60">30-Day Revenue Trend</h3>
          </div>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.dailyBreakdown ?? []} margin={{ top: 5, right: 10, left: -15, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradCod" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradOnline" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.06)" />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#6b8176' }} tickFormatter={(v) => v?.slice(5)} />
                <YAxis tick={{ fontSize: 10, fill: '#6b8176' }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="cod" name="COD" stroke="#f97316" fill="url(#gradCod)" strokeWidth={2} />
                <Area type="monotone" dataKey="online" name="Online" stroke="#10b981" fill="url(#gradOnline)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex items-center justify-center gap-5 text-xs font-semibold">
            <span className="flex items-center gap-1.5 text-orange-600 dark:text-orange-300"><span className="h-2.5 w-2.5 rounded-full bg-orange-500" /> COD</span>
            <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-300"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Online</span>
          </div>
        </div>

        {/* Payment Split Pie */}
        <div className={`${glass} p-6`}>
          <div className="mb-5 flex items-center gap-2">
            <Banknote className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
            <h3 className="text-sm font-bold uppercase tracking-[0.2em] text-[#335044] dark:text-white/60">Payment Split</h3>
          </div>
          {pieData.length > 0 ? (
            <div className="flex flex-col items-center">
              <div className="h-[200px] w-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={85}
                      paddingAngle={4}
                      dataKey="value"
                      stroke="none"
                    >
                      {pieData.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => money(Number(v ?? 0))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 space-y-2">
                {pieData.map((d, i) => (
                  <div key={d.name} className="flex items-center gap-3 text-sm">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: PIE_COLORS[i] }} />
                    <span className="font-semibold text-[#335044] dark:text-white/70">{d.name}</span>
                    <span className="ml-auto font-bold tabular-nums text-[#072617] dark:text-white">{money(d.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex h-[200px] items-center justify-center text-sm text-[#6b8176] dark:text-white/40">
              No revenue data for this period
            </div>
          )}
        </div>
      </div>

      {/* COD Cash with Delivery Boys */}
      <div className={`${glass} p-6`}>
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-orange-600 dark:text-orange-300" />
            <h3 className="text-sm font-bold uppercase tracking-[0.2em] text-[#335044] dark:text-white/60">COD Cash with Delivery Partners</h3>
          </div>
          <p className="text-xs text-[#6b8176] dark:text-white/40">
            Total: {money((data?.codWithDeliveryBoys ?? []).reduce((s, d) => s + d.totalCodCollected, 0))}
          </p>
        </div>

        {data?.codWithDeliveryBoys && data.codWithDeliveryBoys.length > 0 ? (
          <div className="space-y-3">
            {data.codWithDeliveryBoys.map((db) => (
              <div
                key={db.deliveryBoyId}
                className="flex flex-col gap-3 rounded-2xl border border-white/40 bg-white/60 p-4 shadow-sm backdrop-blur transition hover:bg-white/70 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-orange-500/12 text-orange-700 dark:text-orange-200">
                    <Truck className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#072617] dark:text-white">{db.deliveryBoyName}</p>
                    <p className="text-xs text-[#6b8176] dark:text-white/45">{db.orderCount} deliveries</p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">Cash to collect</p>
                    <p className="text-lg font-extrabold tabular-nums text-orange-700 dark:text-orange-300">{money(db.totalCodCollected)}</p>
                  </div>
                  {db.deliveryBoyMobile && (
                    <a
                      href={`tel:${db.deliveryBoyMobile.replace(/[^\d+]/g, '')}`}
                      className="grid h-9 w-9 place-items-center rounded-full border border-emerald-200 bg-emerald-500/10 text-emerald-700 transition hover:-translate-y-0.5 hover:bg-emerald-500/15 dark:border-emerald-400/20 dark:text-emerald-200"
                    >
                      <Phone className="h-4 w-4" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center justify-center py-12 text-sm text-[#6b8176] dark:text-white/40">
            No COD cash pending with delivery partners
          </div>
        )}
      </div>
    </div>
  )
}

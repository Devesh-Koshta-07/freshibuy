'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Banknote,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  Loader2,
  Phone,
  RefreshCw,
  ShieldCheck,
  Truck,
  Wallet,
} from 'lucide-react'
import toast from 'react-hot-toast'

type Period = 'today' | 'yesterday' | '7days' | '30days' | 'lifetime'
type DeliveryPayoutPreference = 'daily' | 'weekly' | 'monthly'
type DeliveryPayoutWindow = 'today' | '7days' | '30days' | 'all'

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

interface EarningsData {
  periods: Record<string, PeriodData>
  dailyBreakdown: DailyBreakdown[]
  codWithDeliveryBoys: Array<{
    deliveryBoyId: string
    deliveryBoyName: string
    deliveryBoyMobile: string
    totalCodCollected: number
    orderCount: number
  }>
}

interface CodSettlementsData {
  totalPending: number
  pendingByBoy: Array<{
    deliveryBoyId: string
    deliveryBoyName: string
    deliveryBoyMobile: string
    totalAmount: number
    orderCount: number
    settlements: Array<{
      _id: string
      orderId: string
      amount: number
      createdAt: string
    }>
  }>
  recentlyCollected: Array<{
    _id: string
    amount: number
    collectedAt: string | null
    deliveryBoy: {
      name: string
      mobile: string
    }
    collectedBy: string
    notes: string
  }>
}

interface DeliveryPayoutsData {
  totals: {
    outstandingCommission: number
    paidCommission: number
  }
  partners: Array<{
    deliveryBoyId: string
    deliveryBoyName: string
    deliveryBoyMobile: string
    deliveryBoyImage: string
    payoutPreference: DeliveryPayoutPreference
    deliveredOrderCount: number
    totalDeliveredValue: number
    outstandingOrderCount: number
    outstandingCommission: number
    todayCommissionAvailable: number
    weeklyCommissionAvailable: number
    monthlyCommissionAvailable: number
    paidCommission: number
    lastPaidAt: string | null
  }>
  recentPayouts: Array<{
    _id: string
    deliveryBoyId: string
    deliveryBoyName: string
    deliveryBoyMobile: string
    deliveryBoyImage: string
    deliveryOrderCount: number
    totalOrderValue: number
    commissionAmount: number
    commissionPercent: number
    cadence: string
    coveredFrom: string | null
    coveredTo: string | null
    paidAt: string | null
    paidBy: string
    notes: string
  }>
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

const PIE_COLORS = ['#f97316', '#10b981']
const glass =
  'rounded-[1.85rem] border border-white/35 bg-white/55 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

const money = (amt: number) =>
  `\u20B9${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.max(0, amt || 0))}`

const formatDate = (value?: string | null) => {
  if (!value) return 'Pending'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return 'Pending'
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed)
}

const payoutPreferenceLabel: Record<DeliveryPayoutPreference, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
}

const payoutWindowButtons: Array<{
  window: DeliveryPayoutWindow
  label: string
  getAmount: (partner: DeliveryPayoutsData['partners'][number]) => number
}> = [
  {
    window: 'today',
    label: 'Daily',
    getAmount: (partner) => partner.todayCommissionAvailable,
  },
  {
    window: '7days',
    label: 'Weekly',
    getAmount: (partner) => partner.weeklyCommissionAvailable,
  },
  {
    window: '30days',
    label: 'Monthly',
    getAmount: (partner) => partner.monthlyCommissionAvailable,
  },
  {
    window: 'all',
    label: 'All due',
    getAmount: (partner) => partner.outstandingCommission,
  },
]

const CustomTooltip = ({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: Array<{ value: number; name: string; color: string }>
  label?: string
}) => {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-2xl border border-white/30 bg-white/90 px-4 py-3 shadow-xl backdrop-blur-xl dark:border-white/10 dark:bg-[#0f1f18]/95">
      <p className="text-xs font-semibold text-[#335044] dark:text-white/60">{label}</p>
      {payload.map((item) => (
        <p key={item.name} className="mt-1 text-sm font-bold" style={{ color: item.color }}>
          {item.name}: {money(item.value)}
        </p>
      ))}
    </div>
  )
}

const statusPill = (tone: 'emerald' | 'amber' | 'slate') =>
  tone === 'emerald'
    ? 'border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200'
    : tone === 'amber'
      ? 'border-amber-200 bg-amber-500/10 text-amber-800 dark:border-amber-400/20 dark:text-amber-200'
      : 'border-white/55 bg-white/60 text-[#335044] dark:border-white/10 dark:bg-white/5 dark:text-white/60'

export default function AdminEarnings() {
  const [earningsData, setEarningsData] = useState<EarningsData | null>(null)
  const [settlementsData, setSettlementsData] = useState<CodSettlementsData | null>(null)
  const [payoutsData, setPayoutsData] = useState<DeliveryPayoutsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activePeriod, setActivePeriod] = useState<Period>('today')
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [collectionNotes, setCollectionNotes] = useState<Record<string, string>>({})
  const [payoutNotes, setPayoutNotes] = useState<Record<string, string>>({})

  const fetchAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [earningsRes, settlementsRes, payoutsRes] = await Promise.all([
        fetch('/api/admin/earnings', { cache: 'no-store' }),
        fetch('/api/admin/cod-settlements', { cache: 'no-store' }),
        fetch('/api/admin/delivery-payouts', { cache: 'no-store' }),
      ])

      const [earningsJson, settlementsJson, payoutsJson] = await Promise.all([
        earningsRes.json().catch(() => null),
        settlementsRes.json().catch(() => null),
        payoutsRes.json().catch(() => null),
      ])

      if (!earningsRes.ok) throw new Error((earningsJson as { error?: string } | null)?.error || 'Failed to load earnings')
      if (!settlementsRes.ok) throw new Error((settlementsJson as { error?: string } | null)?.error || 'Failed to load COD settlements')
      if (!payoutsRes.ok) throw new Error((payoutsJson as { error?: string } | null)?.error || 'Failed to load payout records')

      setEarningsData(earningsJson as EarningsData)
      setSettlementsData(settlementsJson as CodSettlementsData)
      setPayoutsData(payoutsJson as DeliveryPayoutsData)
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : 'Failed to load earnings')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchAll()
  }, [fetchAll])

  const handleCollect = useCallback(
    async (body: Record<string, string>, busyId: string) => {
      setBusyKey(busyId)
      try {
        const response = await fetch('/api/admin/cod-settlements', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        const payload = (await response.json().catch(() => null)) as { message?: string; error?: string } | null
        if (!response.ok) {
          throw new Error(payload?.error || payload?.message || 'Failed to mark collected')
        }
        toast.success(payload?.message || 'Collection recorded.')
        await fetchAll()
      } catch (actionError) {
        toast.error(actionError instanceof Error ? actionError.message : 'Failed to mark collected')
      } finally {
        setBusyKey(null)
      }
    },
    [fetchAll],
  )

  const handlePayout = useCallback(
    async (deliveryBoyId: string, window: DeliveryPayoutWindow) => {
      const busyId = `payout:${deliveryBoyId}:${window}`
      setBusyKey(busyId)
      try {
        const response = await fetch('/api/admin/delivery-payouts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deliveryBoyId,
            window,
            notes: payoutNotes[deliveryBoyId]?.trim() || '',
          }),
        })
        const payload = (await response.json().catch(() => null)) as { message?: string; error?: string } | null
        if (!response.ok) {
          throw new Error(payload?.error || payload?.message || 'Failed to record payout')
        }
        toast.success(payload?.message || 'Payout recorded.')
        await fetchAll()
      } catch (actionError) {
        toast.error(actionError instanceof Error ? actionError.message : 'Failed to record payout')
      } finally {
        setBusyKey(null)
      }
    },
    [fetchAll, payoutNotes],
  )

  const currentPeriod: PeriodData = earningsData?.periods?.[PERIOD_MAP[activePeriod]] ?? {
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
  ].filter((entry) => entry.value > 0)

  const financeCards = useMemo(
    () => [
      {
        label: 'COD pending to collect',
        value: money(settlementsData?.totalPending ?? 0),
        icon: Banknote,
        tone: 'amber' as const,
      },
      {
        label: 'Commission pending to pay',
        value: money(payoutsData?.totals.outstandingCommission ?? 0),
        icon: Wallet,
        tone: 'amber' as const,
      },
      {
        label: 'Commission already paid',
        value: money(payoutsData?.totals.paidCommission ?? 0),
        icon: ShieldCheck,
        tone: 'emerald' as const,
      },
      {
        label: 'Riders holding COD',
        value: String(settlementsData?.pendingByBoy.length ?? 0),
        icon: Truck,
        tone: 'slate' as const,
      },
    ],
    [payoutsData, settlementsData],
  )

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
        <button
          onClick={() => void fetchAll()}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:bg-emerald-700"
        >
          <RefreshCw className="h-4 w-4" /> Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
      >
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
            FRESHIBY Revenue
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white sm:text-[2.5rem]">
            Earnings Dashboard
          </h1>
          <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
            Revenue analytics, COD collection tracking, and rider payout records in one control room.
          </p>
        </div>
        <button
          onClick={() => void fetchAll()}
          className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-800 shadow-sm transition hover:-translate-y-0.5 hover:bg-emerald-500/15 dark:border-emerald-400/20 dark:text-emerald-200"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </motion.div>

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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
              <CalendarDays className="h-5 w-5" />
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
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className={`${glass} p-6`}>
          <div className="mb-5 flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
            <h3 className="text-sm font-bold uppercase tracking-[0.2em] text-[#335044] dark:text-white/60">30-Day Revenue Trend</h3>
          </div>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={earningsData?.dailyBreakdown ?? []} margin={{ top: 5, right: 10, left: -15, bottom: 0 }}>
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
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#6b8176' }} tickFormatter={(value) => value?.slice(5)} />
                <YAxis tick={{ fontSize: 10, fill: '#6b8176' }} tickFormatter={(value) => `\u20B9${(Number(value) / 1000).toFixed(0)}k`} />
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
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={4} dataKey="value" stroke="none">
                      {pieData.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => money(Number(value ?? 0))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 space-y-2">
                {pieData.map((entry, index) => (
                  <div key={entry.name} className="flex items-center gap-3 text-sm">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: PIE_COLORS[index] }} />
                    <span className="font-semibold text-[#335044] dark:text-white/70">{entry.name}</span>
                    <span className="ml-auto font-bold tabular-nums text-[#072617] dark:text-white">{money(entry.value)}</span>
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {financeCards.map((card) => {
          const Icon = card.icon
          return (
            <div key={card.label} className={`${glass} p-5`}>
              <div className="flex items-center gap-3">
                <div
                  className={[
                    'grid h-11 w-11 place-items-center rounded-2xl border',
                    card.tone === 'amber'
                      ? 'border-amber-200 bg-amber-500/12 text-amber-700 dark:border-amber-400/20 dark:text-amber-200'
                      : card.tone === 'emerald'
                        ? 'border-emerald-200 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/20 dark:text-emerald-200'
                        : 'border-white/55 bg-white/55 text-[#335044] dark:border-white/10 dark:bg-white/5 dark:text-white/70',
                  ].join(' ')}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">{card.label}</p>
                  <p className="mt-0.5 text-xl font-extrabold tabular-nums text-[#072617] dark:text-white">{card.value}</p>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
        <section className={`${glass} p-6`}>
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">COD collection ledger</h2>
              <p className="mt-1 text-sm text-[#335044] dark:text-white/60">
                Mark whether COD cash has been collected from each rider and keep an audit trail.
              </p>
            </div>
            <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${statusPill('amber')}`}>
              {money(settlementsData?.totalPending ?? 0)} pending
            </span>
          </div>

          <div className="space-y-4">
            {(settlementsData?.pendingByBoy ?? []).length ? (
              settlementsData?.pendingByBoy.map((partner) => (
                <div key={partner.deliveryBoyId} className="rounded-[1.55rem] border border-white/40 bg-white/60 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-3">
                        <p className="text-base font-bold text-[#072617] dark:text-white">{partner.deliveryBoyName}</p>
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusPill('amber')}`}>
                          {partner.orderCount} COD order{partner.orderCount === 1 ? '' : 's'}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-[#6b8176] dark:text-white/45">{money(partner.totalAmount)} waiting to be collected</p>
                    </div>
                    <div className="flex items-center gap-3">
                      {partner.deliveryBoyMobile ? (
                        <a
                          href={`tel:${partner.deliveryBoyMobile.replace(/[^\d+]/g, '')}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-emerald-200 bg-emerald-500/10 text-emerald-700 transition hover:-translate-y-0.5 hover:bg-emerald-500/15 dark:border-emerald-400/20 dark:text-emerald-200"
                        >
                          <Phone className="h-4 w-4" />
                        </a>
                      ) : null}
                      <button
                        type="button"
                        disabled={busyKey === `collect-all:${partner.deliveryBoyId}`}
                        onClick={() =>
                          void handleCollect(
                            {
                              deliveryBoyId: partner.deliveryBoyId,
                              notes: collectionNotes[partner.deliveryBoyId]?.trim() || '',
                            },
                            `collect-all:${partner.deliveryBoyId}`,
                          )
                        }
                        className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-orange-400 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_18px_36px_-24px_rgba(255,132,0,0.62)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {busyKey === `collect-all:${partner.deliveryBoyId}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                        Mark all collected
                      </button>
                    </div>
                  </div>

                  <textarea
                    value={collectionNotes[partner.deliveryBoyId] ?? ''}
                    onChange={(event) =>
                      setCollectionNotes((current) => ({
                        ...current,
                        [partner.deliveryBoyId]: event.target.value,
                      }))
                    }
                    placeholder="Optional note for this collection record"
                    className="mt-4 min-h-[86px] w-full rounded-2xl border border-white/55 bg-white/70 px-4 py-3 text-sm text-[#072617] shadow-sm outline-none transition focus:border-orange-300/70 focus:ring-2 focus:ring-orange-300/25 dark:border-white/10 dark:bg-white/5 dark:text-white"
                  />

                  <div className="mt-4 grid gap-3">
                    {partner.settlements.map((settlement) => (
                      <div key={settlement._id} className="flex flex-col gap-3 rounded-2xl border border-white/35 bg-white/55 p-3 dark:border-white/10 dark:bg-white/[0.04] sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-sm font-semibold text-[#072617] dark:text-white">
                            Order #{settlement.orderId.slice(-6).toUpperCase()}
                          </p>
                          <p className="mt-1 text-xs text-[#6b8176] dark:text-white/45">
                            {money(settlement.amount)} - created {formatDate(settlement.createdAt)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyKey === `collect:${settlement._id}`}
                          onClick={() =>
                            void handleCollect(
                              {
                                settlementId: settlement._id,
                                notes: collectionNotes[partner.deliveryBoyId]?.trim() || '',
                              },
                              `collect:${settlement._id}`,
                            )
                          }
                          className="inline-flex items-center justify-center gap-2 rounded-full border border-orange-200 bg-orange-500/10 px-4 py-2 text-xs font-semibold text-orange-800 transition hover:bg-orange-500/15 disabled:cursor-not-allowed disabled:opacity-60 dark:border-orange-400/20 dark:text-orange-200"
                        >
                          {busyKey === `collect:${settlement._id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                          Collected
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-[1.55rem] border border-dashed border-emerald-200 bg-emerald-500/8 px-5 py-8 text-sm text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200">
                No COD cash is currently pending with delivery partners for this store.
              </div>
            )}
          </div>
        </section>

        <section className={`${glass} p-6`}>
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">Recent collection history</h2>
              <p className="mt-1 text-sm text-[#335044] dark:text-white/60">
                Latest COD handovers recorded by the admin team.
              </p>
            </div>
            <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${statusPill('emerald')}`}>
              {(settlementsData?.recentlyCollected.length ?? 0).toLocaleString('en-IN')} records
            </span>
          </div>

          <div className="space-y-3">
            {(settlementsData?.recentlyCollected ?? []).length ? (
              settlementsData?.recentlyCollected.map((entry) => (
                <div key={entry._id} className="rounded-2xl border border-white/40 bg-white/60 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#072617] dark:text-white">{entry.deliveryBoy.name}</p>
                      <p className="mt-1 text-xs text-[#6b8176] dark:text-white/45">
                        {entry.deliveryBoy.mobile || 'Mobile not available'} - collected by {entry.collectedBy}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">{money(entry.amount)}</span>
                  </div>
                  <p className="mt-2 text-xs text-[#6b8176] dark:text-white/45">{formatDate(entry.collectedAt)}</p>
                  {entry.notes ? (
                    <p className="mt-2 text-xs text-[#335044] dark:text-white/55">{entry.notes}</p>
                  ) : null}
                </div>
              ))
            ) : (
              <div className="rounded-[1.55rem] border border-dashed border-white/35 bg-white/45 px-5 py-8 text-sm text-[#6b8176] dark:border-white/10 dark:bg-white/[0.04] dark:text-white/45">
                No COD collection records yet.
              </div>
            )}
          </div>
        </section>
      </div>

      <section className={`${glass} p-6`}>
        <div className="mb-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">Delivery partner payouts</h2>
            <p className="mt-1 text-sm text-[#335044] dark:text-white/60">
              Record rider commissions daily, weekly, monthly, or all-at-once depending on the partner&apos;s preference.
            </p>
          </div>
          <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${statusPill('amber')}`}>
            {money(payoutsData?.totals.outstandingCommission ?? 0)} outstanding
          </span>
        </div>

        <div className="space-y-4">
          {(payoutsData?.partners ?? []).length ? (
            payoutsData?.partners.map((partner) => (
              <div key={partner.deliveryBoyId} className="rounded-[1.6rem] border border-white/40 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="text-lg font-extrabold tracking-[-0.03em] text-[#072617] dark:text-white">{partner.deliveryBoyName}</h3>
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusPill('slate')}`}>
                        Prefers {payoutPreferenceLabel[partner.payoutPreference]}
                      </span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                      <div className="rounded-2xl border border-white/35 bg-white/55 px-4 py-3 dark:border-white/10 dark:bg-white/[0.04]">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">Outstanding</p>
                        <p className="mt-1 text-lg font-bold text-amber-700 dark:text-amber-300">{money(partner.outstandingCommission)}</p>
                      </div>
                      <div className="rounded-2xl border border-white/35 bg-white/55 px-4 py-3 dark:border-white/10 dark:bg-white/[0.04]">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">Paid so far</p>
                        <p className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-300">{money(partner.paidCommission)}</p>
                      </div>
                      <div className="rounded-2xl border border-white/35 bg-white/55 px-4 py-3 dark:border-white/10 dark:bg-white/[0.04]">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">Delivered orders</p>
                        <p className="mt-1 text-lg font-bold text-[#072617] dark:text-white">{partner.deliveredOrderCount}</p>
                      </div>
                      <div className="rounded-2xl border border-white/35 bg-white/55 px-4 py-3 dark:border-white/10 dark:bg-white/[0.04]">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">Last payout</p>
                        <p className="mt-1 text-sm font-semibold text-[#072617] dark:text-white">{formatDate(partner.lastPaidAt)}</p>
                      </div>
                    </div>
                  </div>

                  {partner.deliveryBoyMobile ? (
                    <a
                      href={`tel:${partner.deliveryBoyMobile.replace(/[^\d+]/g, '')}`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-emerald-200 bg-emerald-500/10 text-emerald-700 transition hover:-translate-y-0.5 hover:bg-emerald-500/15 dark:border-emerald-400/20 dark:text-emerald-200"
                    >
                      <Phone className="h-4 w-4" />
                    </a>
                  ) : null}
                </div>

                <textarea
                  value={payoutNotes[partner.deliveryBoyId] ?? ''}
                  onChange={(event) =>
                    setPayoutNotes((current) => ({
                      ...current,
                      [partner.deliveryBoyId]: event.target.value,
                    }))
                  }
                  placeholder="Optional note for this payout record"
                  className="mt-4 min-h-[86px] w-full rounded-2xl border border-white/55 bg-white/70 px-4 py-3 text-sm text-[#072617] shadow-sm outline-none transition focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/25 dark:border-white/10 dark:bg-white/5 dark:text-white"
                />

                <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  {payoutWindowButtons.map((entry) => {
                    const amount = entry.getAmount(partner)
                    const isBusy = busyKey === `payout:${partner.deliveryBoyId}:${entry.window}`

                    return (
                      <button
                        key={entry.window}
                        type="button"
                        disabled={isBusy || amount <= 0}
                        onClick={() => void handlePayout(partner.deliveryBoyId, entry.window)}
                        className="rounded-2xl border border-white/35 bg-gradient-to-r from-emerald-600 to-green-500 px-4 py-3 text-left text-white shadow-[0_18px_36px_-24px_rgba(16,185,129,0.62)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:from-slate-300 disabled:to-slate-300 disabled:text-slate-600 disabled:shadow-none dark:disabled:from-slate-700 dark:disabled:to-slate-700 dark:disabled:text-slate-300"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-semibold">{entry.label}</span>
                          {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}
                        </div>
                        <p className="mt-2 text-lg font-extrabold">{money(amount)}</p>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))
          ) : (
            <div className="rounded-[1.55rem] border border-dashed border-white/35 bg-white/45 px-5 py-8 text-sm text-[#6b8176] dark:border-white/10 dark:bg-white/[0.04] dark:text-white/45">
              No rider payout records yet.
            </div>
          )}
        </div>
      </section>

      <section className={`${glass} p-6`}>
        <div className="mb-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">Recent payout history</h2>
            <p className="mt-1 text-sm text-[#335044] dark:text-white/60">
              Audit trail for commission payouts already recorded.
            </p>
          </div>
          <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${statusPill('emerald')}`}>
            {money(payoutsData?.totals.paidCommission ?? 0)} paid
          </span>
        </div>

        <div className="space-y-3">
          {(payoutsData?.recentPayouts ?? []).length ? (
            payoutsData?.recentPayouts.map((entry) => (
              <div key={entry._id} className="rounded-2xl border border-white/40 bg-white/60 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="text-base font-semibold text-[#072617] dark:text-white">{entry.deliveryBoyName}</p>
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusPill('emerald')}`}>
                        {entry.cadence}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#6b8176] dark:text-white/45">
                      {entry.deliveryOrderCount} order{entry.deliveryOrderCount === 1 ? '' : 's'} - paid by {entry.paidBy} - {formatDate(entry.paidAt)}
                    </p>
                    {entry.notes ? (
                      <p className="mt-2 text-xs text-[#335044] dark:text-white/55">{entry.notes}</p>
                    ) : null}
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300">{money(entry.commissionAmount)}</p>
                    <p className="mt-1 text-xs text-[#6b8176] dark:text-white/45">{money(entry.totalOrderValue)} order value</p>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="rounded-[1.55rem] border border-dashed border-white/35 bg-white/45 px-5 py-8 text-sm text-[#6b8176] dark:border-white/10 dark:bg-white/[0.04] dark:text-white/45">
              No payout history yet.
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Banknote,
  CalendarClock,
  CheckCircle2,
  IndianRupee,
  Loader2,
  RefreshCw,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import toast from 'react-hot-toast'

type DeliveryPayoutPreference = 'daily' | 'weekly' | 'monthly'

type EarningsPayload = {
  payoutPreference: DeliveryPayoutPreference
  periods: Record<
    string,
    {
      totalOrderValue: number
      totalOrders: number
      commission: number
      commissionPending: number
      commissionPaid: number
      codCash: number
      codToReturn: number
      codOrders: number
      onlineOrders: number
      commissionPercent: number
    }
  >
  balances: {
    commissionPendingFromAdmin: number
    commissionPaidByAdmin: number
    codPendingToAdmin: number
    moneyGivenToAdmin: number
  }
  dailyTrend: Array<{
    date: string
    orderValue: number
    commissionEarned: number
    codCollected: number
    moneyGivenToAdmin: number
    paidByAdmin: number
  }>
  recentDeliveries: Array<{
    _id: string
    totalAmount: number
    paymentMethod: string
    commission: number
    deliveryAt: string | null
    customerName: string
    city: string
    itemCount: number
    payoutStatus: 'paid' | 'pending'
    cashToAdminStatus: 'collected' | 'pending' | 'not_applicable'
  }>
  recentCollections: Array<{
    _id: string
    amount: number
    collectedAt: string | null
    notes: string
  }>
  recentPayouts: Array<{
    _id: string
    amount: number
    cadence: string
    paidAt: string | null
    notes: string
    orderCount: number
  }>
}

const money = (value: number) =>
  `\u20B9${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.max(0, value || 0))}`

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

const preferenceLabel: Record<DeliveryPayoutPreference, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
}

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-5 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

const StatusPill = ({
  label,
  tone,
}: {
  label: string
  tone: 'emerald' | 'amber' | 'slate'
}) => {
  const toneClass =
    tone === 'emerald'
      ? 'border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200'
      : tone === 'amber'
        ? 'border-amber-200 bg-amber-500/10 text-amber-800 dark:border-amber-400/20 dark:text-amber-200'
        : 'border-white/55 bg-white/55 text-[#335044] dark:border-white/10 dark:bg-white/5 dark:text-white/55'

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${toneClass}`}>
      {label}
    </span>
  )
}

export default function DeliveryEarningsPage() {
  const [data, setData] = useState<EarningsPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingPreference, setSavingPreference] = useState(false)
  const [selectedPreference, setSelectedPreference] = useState<DeliveryPayoutPreference>('weekly')

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/delivery/earnings', { cache: 'no-store' })
      const payload = (await response.json().catch(() => null)) as EarningsPayload | { error?: string } | null

      if (!response.ok || !payload || 'error' in payload) {
        const errMsg = payload && 'error' in payload ? (payload as { error?: string }).error : undefined
        throw new Error(errMsg || 'Failed to load earnings')
      }

      setData(payload as EarningsPayload)
      setSelectedPreference((payload as EarningsPayload).payoutPreference)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load earnings')
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const savePreference = useCallback(async () => {
    if (savingPreference) return

    setSavingPreference(true)
    try {
      const response = await fetch('/api/user/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deliveryPayoutPreference: selectedPreference }),
      })
      const payload = (await response.json().catch(() => null)) as { message?: string; deliveryPayoutPreference?: DeliveryPayoutPreference } | null

      if (!response.ok) {
        throw new Error(payload?.message || 'Failed to update payout preference')
      }

      setData((current) => (current ? { ...current, payoutPreference: selectedPreference } : current))
      toast.success(`Payout preference saved as ${preferenceLabel[selectedPreference].toLowerCase()}.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update payout preference')
    } finally {
      setSavingPreference(false)
    }
  }, [savingPreference, selectedPreference])

  const summaryCards = useMemo(() => {
    if (!data) return []

    return [
      {
        label: 'Pending from platform',
        value: money(data.balances.commissionPendingFromAdmin),
        hint: 'Commission not paid yet',
        icon: Wallet,
        tone: 'emerald' as const,
      },
      {
        label: 'Paid by platform',
        value: money(data.balances.commissionPaidByAdmin),
        hint: 'Commission already received',
        icon: CheckCircle2,
        tone: 'emerald' as const,
      },
      {
        label: 'You owe platform',
        value: money(data.balances.codPendingToAdmin),
        hint: 'COD cash still pending',
        icon: Banknote,
        tone: 'amber' as const,
      },
      {
        label: 'Given to platform',
        value: money(data.balances.moneyGivenToAdmin),
        hint: 'Cash already collected from you',
        icon: IndianRupee,
        tone: 'slate' as const,
      },
    ]
  }, [data])

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f4f7f5] px-4 pb-16 pt-28 dark:bg-[#0a0f0d] sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-center py-32">
          <div className="flex flex-col items-center gap-4">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
            <p className="text-sm font-semibold text-[#335044] dark:text-white/60">Loading earnings ledger...</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.14),transparent_28%),linear-gradient(180deg,#eef8f2_0%,#f6faf8_48%,#edf7f1_100%)] px-4 pb-16 pt-28 dark:bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.18),transparent_20%),linear-gradient(180deg,#07110d_0%,#0b1612_52%,#09110d_100%)] sm:px-6">
      <div className="mx-auto max-w-6xl space-y-8">
        <motion.header
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between"
        >
          <div className="max-w-3xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
              FRESHIBY Rider Wallet
            </p>
            <h1 className="mt-2 text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] text-[#052614] dark:text-white sm:text-[2.85rem]">
              Earnings & Cash Ledger
            </h1>
            <p className="mt-3 text-sm leading-7 text-[#335044] dark:text-white/60">
              Track what the platform still owes you, what COD cash you still need to hand over, and every collection or
              payout that has already been recorded.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className={`${cardClass} flex items-center gap-3 px-4 py-3`}>
              <CalendarClock className="h-4 w-4 text-emerald-700 dark:text-emerald-200" />
              <span className="text-sm font-semibold text-[#052614] dark:text-white">
                Preference: {preferenceLabel[selectedPreference]}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-500/10 px-4 py-2.5 text-sm font-semibold text-emerald-800 shadow-sm transition hover:-translate-y-0.5 hover:bg-emerald-500/15 dark:border-emerald-400/20 dark:text-emerald-200"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>
          </div>
        </motion.header>

        <section className={`${cardClass} p-6`}>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                Payout cadence
              </p>
              <h2 className="mt-2 text-xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                Choose how often you want commission payouts
              </h2>
              <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
                The platform can still pay you manually, but this preference shows the payout cycle you usually want.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <div className="inline-flex rounded-2xl border border-white/35 bg-white/70 p-1 shadow-sm dark:border-white/10 dark:bg-white/5">
                {(['daily', 'weekly', 'monthly'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setSelectedPreference(option)}
                    className={[
                      'rounded-xl px-4 py-2 text-sm font-semibold transition',
                      selectedPreference === option
                        ? 'bg-[#052614] text-white shadow-[0_18px_40px_-26px_rgba(7,26,19,0.6)] dark:bg-white dark:text-[#052614]'
                        : 'text-[#335044] hover:bg-emerald-100/60 dark:text-white/70 dark:hover:bg-emerald-400/10',
                    ].join(' ')}
                  >
                    {preferenceLabel[option]}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => void savePreference()}
                disabled={savingPreference || data?.payoutPreference === selectedPreference}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-5 py-3 text-sm font-semibold text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {savingPreference ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Save preference
              </button>
            </div>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {summaryCards.map((card) => {
            const Icon = card.icon
            const iconTone =
              card.tone === 'amber'
                ? 'border-amber-200 bg-amber-500/10 text-amber-700 dark:border-amber-400/20 dark:text-amber-200'
                : card.tone === 'slate'
                  ? 'border-white/55 bg-white/55 text-[#335044] dark:border-white/10 dark:bg-white/5 dark:text-white/70'
                  : 'border-emerald-200 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/20 dark:text-emerald-200'

            return (
              <div key={card.label} className={cardClass}>
                <div className="flex items-center gap-4">
                  <div className={`grid h-12 w-12 place-items-center rounded-2xl border ${iconTone}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                      {card.label}
                    </p>
                    <p className="mt-1 text-2xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                      {card.value}
                    </p>
                    <p className="mt-1 text-xs text-[#6b8176] dark:text-white/45">{card.hint}</p>
                  </div>
                </div>
              </div>
            )
          })}
        </section>

        <section className="grid gap-4 lg:grid-cols-3">
          <div className={cardClass}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
              Today
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">
              {money(data?.periods.today?.commission ?? 0)}
            </p>
            <p className="mt-2 text-sm text-[#335044] dark:text-white/60">
              {(data?.periods.today?.totalOrders ?? 0).toLocaleString('en-IN')} deliveries completed today.
            </p>
          </div>
          <div className={cardClass}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
              Last 7 days
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">
              {money(data?.periods.sevenDays?.commission ?? 0)}
            </p>
            <p className="mt-2 text-sm text-[#335044] dark:text-white/60">
              {money(data?.periods.sevenDays?.codToReturn ?? 0)} COD cash was due to platform in this window.
            </p>
          </div>
          <div className={cardClass}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
              Lifetime
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">
              {money(data?.periods.lifetime?.commission ?? 0)}
            </p>
            <p className="mt-2 text-sm text-[#335044] dark:text-white/60">
              {data?.periods.lifetime?.commissionPercent ?? 10}% rider commission on delivered orders.
            </p>
          </div>
        </section>

        <section className={`${cardClass} p-6`}>
          <div className="mb-5 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
            <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-[#335044] dark:text-white/60">
              30-day cash flow
            </h2>
          </div>
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.dailyTrend ?? []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="earningsCommission" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="earningsReturned" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="earningsPaid" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(82,105,92,0.18)" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#6b8176' }} tickFormatter={(value) => value?.slice(5)} />
                <YAxis tick={{ fontSize: 11, fill: '#6b8176' }} tickFormatter={(value) => `\u20B9${Math.round(Number(value) / 1000)}k`} />
                <Tooltip
                  formatter={(value) => money(Number(value ?? 0))}
                  labelFormatter={(value) => formatDate(`${value}T00:00:00.000Z`)}
                />
                <Area type="monotone" dataKey="commissionEarned" name="Commission earned" stroke="#10b981" fill="url(#earningsCommission)" strokeWidth={2.2} />
                <Area type="monotone" dataKey="moneyGivenToAdmin" name="Cash given to platform" stroke="#f97316" fill="url(#earningsReturned)" strokeWidth={2} />
                <Area type="monotone" dataKey="paidByAdmin" name="Paid by platform" stroke="#2563eb" fill="url(#earningsPaid)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 flex flex-wrap gap-3 text-xs font-semibold">
            <span className="inline-flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Commission earned
            </span>
            <span className="inline-flex items-center gap-2 text-orange-700 dark:text-orange-300">
              <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
              Cash given to platform
            </span>
            <span className="inline-flex items-center gap-2 text-blue-700 dark:text-blue-300">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
              Paid by platform
            </span>
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.5fr_0.9fr]">
          <div className={`${cardClass} overflow-hidden p-0`}>
            <div className="border-b border-black/5 px-6 py-5 dark:border-white/10">
              <h2 className="text-lg font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                Recent deliveries
              </h2>
              <p className="mt-1 text-sm text-[#335044] dark:text-white/60">
                Commission status and COD handover status for your latest orders.
              </p>
            </div>
            <div className="divide-y divide-black/5 dark:divide-white/10">
              {(data?.recentDeliveries ?? []).length ? (
                data?.recentDeliveries.map((delivery) => (
                  <div key={delivery._id} className="px-6 py-4">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <p className="text-base font-semibold text-[#052614] dark:text-white">{delivery.customerName}</p>
                        <p className="mt-1 text-sm text-[#6b8176] dark:text-white/45">
                          {delivery.city || 'City pending'} - {delivery.itemCount} item{delivery.itemCount === 1 ? '' : 's'} - {formatDate(delivery.deliveryAt)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                        <StatusPill
                          label={delivery.payoutStatus === 'paid' ? 'Commission paid' : 'Commission pending'}
                          tone={delivery.payoutStatus === 'paid' ? 'emerald' : 'amber'}
                        />
                        <StatusPill
                          label={
                            delivery.cashToAdminStatus === 'collected'
                              ? 'Cash handed over'
                              : delivery.cashToAdminStatus === 'pending'
                                ? 'Cash pending to admin'
                                : 'No cash due'
                          }
                          tone={
                            delivery.cashToAdminStatus === 'collected'
                              ? 'emerald'
                              : delivery.cashToAdminStatus === 'pending'
                                ? 'amber'
                                : 'slate'
                          }
                        />
                        <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                          {money(delivery.commission)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="px-6 py-10 text-sm text-[#6b8176] dark:text-white/45">
                  No delivery earnings yet.
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className={cardClass}>
              <h2 className="text-lg font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                Cash collected by platform
              </h2>
              <div className="mt-4 space-y-3">
                {(data?.recentCollections ?? []).length ? (
                  data?.recentCollections.map((entry) => (
                    <div key={entry._id} className="rounded-2xl border border-white/55 bg-white/60 p-4 dark:border-white/10 dark:bg-white/5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-semibold text-[#052614] dark:text-white">{money(entry.amount)}</span>
                        <StatusPill label="Collected" tone="emerald" />
                      </div>
                      <p className="mt-2 text-xs text-[#6b8176] dark:text-white/45">{formatDate(entry.collectedAt)}</p>
                      {entry.notes ? (
                        <p className="mt-2 text-xs text-[#335044] dark:text-white/55">{entry.notes}</p>
                      ) : null}
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-[#6b8176] dark:text-white/45">No recorded collections yet.</p>
                )}
              </div>
            </div>

            <div className={cardClass}>
              <h2 className="text-lg font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                Commission payouts
              </h2>
              <div className="mt-4 space-y-3">
                {(data?.recentPayouts ?? []).length ? (
                  data?.recentPayouts.map((entry) => (
                    <div key={entry._id} className="rounded-2xl border border-white/55 bg-white/60 p-4 dark:border-white/10 dark:bg-white/5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-semibold text-[#052614] dark:text-white">{money(entry.amount)}</span>
                        <StatusPill label={`${entry.cadence} payout`} tone="emerald" />
                      </div>
                      <p className="mt-2 text-xs text-[#6b8176] dark:text-white/45">
                        {formatDate(entry.paidAt)} - {entry.orderCount} order{entry.orderCount === 1 ? '' : 's'}
                      </p>
                      {entry.notes ? (
                        <p className="mt-2 text-xs text-[#335044] dark:text-white/55">{entry.notes}</p>
                      ) : null}
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-[#6b8176] dark:text-white/45">No payout record yet.</p>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

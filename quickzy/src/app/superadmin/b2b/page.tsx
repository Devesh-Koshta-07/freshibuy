'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  BarChart3, Loader2, TrendingUp, MapPin, ArrowUpRight,
  ArrowDownRight, Minus, Flame, Layers, Info, Lightbulb, Target,
} from 'lucide-react'
import toast from 'react-hot-toast'

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(119,26,19,0.35)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

type DemandSignal = {
  productName: string
  category: string
  city: string
  totalDemandRequests: number
  totalUpvotes: number
  uniqueRequestors: number
  demandScore: number
}

type HeatmapCell = {
  category: string
  city: string
  demandCount: number
  upvoteCount: number
  heatScore: number
}

type VelocityItem = {
  productName: string
  category: string
  city: string
  recentDemand: number
  priorDemand: number
  growthRate: number
  velocityScore: number
}

type Tab = 'signals' | 'heatmap' | 'velocity'

export default function B2BDashboardPage() {
  const [tab, setTab] = useState<Tab>('signals')
  const [signals, setSignals] = useState<DemandSignal[]>([])
  const [heatmap, setHeatmap] = useState<HeatmapCell[]>([])
  const [velocity, setVelocity] = useState<VelocityItem[]>([])
  const [loading, setLoading] = useState(true)
  const [days, setDays] = useState(30)

  const fetchData = useCallback(async (activeTab: Tab) => {
    setLoading(true)
    try {
      const endpoint = activeTab === 'signals'
        ? 'demand-signals'
        : activeTab === 'heatmap'
          ? 'category-heatmap'
          : 'product-velocity'

      const res = await fetch(
        `/api/superadmin/b2b/demand-signals?endpoint=${endpoint}&days=${days}&limit=30`,
        { credentials: 'include' },
      )
      if (!res.ok) throw new Error('Failed to load')
      const data = await res.json()

      if (activeTab === 'signals') setSignals(data.signals || [])
      else if (activeTab === 'heatmap') setHeatmap(data.heatmap || [])
      else setVelocity(data.products || [])
    } catch {
      toast.error(`Failed to load ${activeTab}`)
    } finally {
      setLoading(false)
    }
  }, [days])

  useEffect(() => {
    void fetchData(tab)
  }, [tab, fetchData])

  const tabs: { key: Tab; label: string; icon: typeof BarChart3 }[] = [
    { key: 'signals', label: 'Demand Signals', icon: Flame },
    { key: 'heatmap', label: 'Category Heatmap', icon: Layers },
    { key: 'velocity', label: 'Product Velocity', icon: TrendingUp },
  ]

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 pb-16 sm:px-6">
      {/* Header */}
      <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 shadow-[0_12px_28px_-10px_rgba(99,102,241,0.5)]">
            <BarChart3 className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-[#2e0a0a] dark:text-white">
              B2B Demand Intelligence
            </h1>
            <p className="mt-1 text-sm text-[#6b3a3a] dark:text-white/60">
              Anonymized demand signals for brand partners and supply planning.
            </p>
          </div>
        </div>

        {/* Contextual help banner */}
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-indigo-200/40 bg-indigo-50/30 p-4 dark:border-indigo-500/15 dark:bg-indigo-500/5">
          <Info className="h-4 w-4 mt-0.5 shrink-0 text-indigo-500" />
          <div className="text-xs leading-relaxed text-indigo-800/70 dark:text-indigo-200/60">
            <strong className="font-bold">How to read this dashboard:</strong>{' '}
            <strong>Demand Signals</strong> show which products are most requested by shoppers.{' '}
            <strong>Category Heatmap</strong> reveals geographic demand clusters.{' '}
            <strong>Product Velocity</strong> tracks growth trends — high velocity = emerging opportunities.
          </div>
        </div>
      </motion.header>

      {/* Tab bar + Days selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-2xl border border-white/30 bg-white/40 p-1 dark:border-white/8 dark:bg-white/4">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                tab === t.key
                  ? 'bg-indigo-500 text-white shadow-[0_8px_20px_-8px_rgba(99,102,241,0.5)]'
                  : 'text-[#6b3a3a] hover:bg-white/60 dark:text-white/50 dark:hover:bg-white/8'
              }`}
            >
              <t.icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          ))}
        </div>

        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="rounded-xl border border-white/30 bg-white/60 px-3 py-2 text-xs font-semibold text-[#2e0a0a] dark:border-white/10 dark:bg-white/5 dark:text-white"
        >
          <option value={7}>Last 7 days</option>
          <option value={14}>Last 14 days</option>
          <option value={30}>Last 30 days</option>
          <option value={60}>Last 60 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
        </div>
      ) : (
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {tab === 'signals' && <SignalsSummary data={signals} />}
          {tab === 'signals' && <SignalsTable data={signals} />}
          {tab === 'heatmap' && <HeatmapSummary data={heatmap} />}
          {tab === 'heatmap' && <HeatmapGrid data={heatmap} />}
          {tab === 'velocity' && <VelocitySummary data={velocity} />}
          {tab === 'velocity' && <VelocityTable data={velocity} />}
        </motion.div>
      )}
    </div>
  )
}

function SignalsTable({ data }: { data: DemandSignal[] }) {
  if (data.length === 0) return <EmptyState label="No demand signals found" />

  return (
    <div className={`${cardClass} overflow-hidden !p-0`}>
      <div className="grid grid-cols-6 gap-2 border-b border-black/5 bg-black/3 px-5 py-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#6b3a3a] dark:border-white/6 dark:bg-white/3 dark:text-white/35">
        <span className="col-span-2">Product</span>
        <span>City</span>
        <span className="text-center">Requests</span>
        <span className="text-center">Upvotes</span>
        <span className="text-center">Score</span>
      </div>
      {data.map((signal, i) => (
        <div
          key={`${signal.productName}-${signal.city}-${i}`}
          className={`grid grid-cols-6 items-center gap-2 border-b border-black/5 px-5 py-3 dark:border-white/5 ${
            i % 2 === 0 ? '' : 'bg-black/[0.015] dark:bg-white/[0.015]'
          }`}
        >
          <div className="col-span-2">
            <p className="text-xs font-bold capitalize text-[#2e0a0a] dark:text-white">
              {signal.productName}
            </p>
            <p className="text-[10px] text-[#6b3a3a] dark:text-white/35">{signal.category}</p>
          </div>
          <span className="flex items-center gap-1 text-xs text-[#6b3a3a] dark:text-white/50">
            <MapPin className="h-3 w-3" />
            {signal.city}
          </span>
          <span className="text-center text-xs font-bold text-[#2e0a0a] dark:text-white">
            {signal.totalDemandRequests}
          </span>
          <span className="text-center text-xs font-bold text-indigo-600 dark:text-indigo-300">
            {signal.totalUpvotes}
          </span>
          <div className="flex justify-center">
            <span className="rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200">
              {signal.demandScore}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}

function HeatmapGrid({ data }: { data: HeatmapCell[] }) {
  if (data.length === 0) return <EmptyState label="No heatmap data available" />

  const maxScore = Math.max(...data.map((d) => d.heatScore), 1)

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {data.slice(0, 18).map((cell, i) => {
        const intensity = Math.min(1, cell.heatScore / maxScore)
        return (
          <motion.div
            key={`${cell.category}-${cell.city}`}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.03 }}
            className={cardClass}
            style={{
              borderLeftWidth: '4px',
              borderLeftColor: `rgba(239, 68, 68, ${0.2 + intensity * 0.8})`,
            }}
          >
            <p className="text-xs font-bold text-[#2e0a0a] dark:text-white">
              {cell.category}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-[10px] text-[#6b3a3a] dark:text-white/40">
              <MapPin className="h-3 w-3" />
              {cell.city}
            </p>
            <div className="mt-3 flex items-end justify-between">
              <div>
                <p className="text-[10px] text-[#6b3a3a] dark:text-white/35">Demand</p>
                <p className="text-lg font-extrabold text-[#2e0a0a] dark:text-white">{cell.demandCount}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-[#6b3a3a] dark:text-white/35">Upvotes</p>
                <p className="text-lg font-extrabold text-red-500">{cell.upvoteCount}</p>
              </div>
            </div>
          </motion.div>
        )
      })}
    </div>
  )
}

function VelocityTable({ data }: { data: VelocityItem[] }) {
  if (data.length === 0) return <EmptyState label="No velocity data available" />

  return (
    <div className={`${cardClass} overflow-hidden !p-0`}>
      <div className="grid grid-cols-5 gap-2 border-b border-black/5 bg-black/3 px-5 py-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#6b3a3a] dark:border-white/6 dark:bg-white/3 dark:text-white/35">
        <span className="col-span-2">Product</span>
        <span className="text-center">Recent</span>
        <span className="text-center">Growth</span>
        <span className="text-center">Velocity</span>
      </div>
      {data.map((item, i) => {
        const isGrowing = item.growthRate > 0
        const isNew = item.priorDemand === 0 && item.recentDemand > 0
        return (
          <div
            key={`${item.productName}-${i}`}
            className={`grid grid-cols-5 items-center gap-2 border-b border-black/5 px-5 py-3 dark:border-white/5 ${
              i % 2 === 0 ? '' : 'bg-black/[0.015] dark:bg-white/[0.015]'
            }`}
          >
            <div className="col-span-2">
              <p className="text-xs font-bold capitalize text-[#2e0a0a] dark:text-white">
                {item.productName}
              </p>
              <p className="text-[10px] text-[#6b3a3a] dark:text-white/35">
                {item.category} · {item.city}
              </p>
            </div>
            <span className="text-center text-xs font-bold text-[#2e0a0a] dark:text-white">
              {item.recentDemand}
            </span>
            <div className="flex items-center justify-center gap-1">
              {isNew ? (
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-500/15 dark:text-blue-200">
                  NEW
                </span>
              ) : isGrowing ? (
                <span className="flex items-center gap-0.5 text-xs font-bold text-emerald-600 dark:text-emerald-300">
                  <ArrowUpRight className="h-3 w-3" />
                  {item.growthRate}%
                </span>
              ) : item.growthRate < 0 ? (
                <span className="flex items-center gap-0.5 text-xs font-bold text-red-500">
                  <ArrowDownRight className="h-3 w-3" />
                  {Math.abs(item.growthRate)}%
                </span>
              ) : (
                <span className="flex items-center gap-0.5 text-xs text-gray-400">
                  <Minus className="h-3 w-3" />
                  0%
                </span>
              )}
            </div>
            <div className="flex justify-center">
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                item.velocityScore > 10
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200'
                  : 'bg-gray-100 text-gray-600 dark:bg-white/8 dark:text-white/50'
              }`}>
                {item.velocityScore}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className={`${cardClass} py-16 text-center`}>
      <BarChart3 className="mx-auto h-12 w-12 text-indigo-300/40" />
      <p className="mt-4 text-lg font-semibold text-[#2e0a0a]/50 dark:text-white/40">{label}</p>
      <p className="mt-1 text-sm text-[#6b3a3a] dark:text-white/30">
        Demand data will appear as users submit and upvote product requests.
      </p>
    </div>
  )
}

/* ─── Summary / Insight Cards ─── */

function SignalsSummary({ data }: { data: DemandSignal[] }) {
  if (data.length === 0) return null
  const top = data[0]
  const totalReqs = data.reduce((s, d) => s + d.totalDemandRequests, 0)
  const totalVotes = data.reduce((s, d) => s + d.totalUpvotes, 0)
  const topCity = data.reduce((acc, d) => {
    acc[d.city] = (acc[d.city] || 0) + d.totalDemandRequests
    return acc
  }, {} as Record<string, number>)
  const hotCity = Object.entries(topCity).sort((a, b) => b[1] - a[1])[0]?.[0] || '—'

  return (
    <div className="mb-4 grid gap-3 sm:grid-cols-3">
      <div className={cardClass}>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6b3a3a] dark:text-white/35">Top Product</p>
        <p className="mt-1 text-lg font-extrabold capitalize text-[#2e0a0a] dark:text-white">{top.productName}</p>
        <p className="mt-1 text-[10px] text-[#6b3a3a] dark:text-white/35">{top.totalDemandRequests} requests · {top.totalUpvotes} upvotes</p>
      </div>
      <div className={cardClass}>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6b3a3a] dark:text-white/35">Total Demand</p>
        <p className="mt-1 text-lg font-extrabold text-[#2e0a0a] dark:text-white">{totalReqs} <span className="text-xs font-normal text-[#6b3a3a] dark:text-white/35">requests</span></p>
        <p className="text-lg font-extrabold text-indigo-500">{totalVotes} <span className="text-xs font-normal text-[#6b3a3a] dark:text-white/35">upvotes</span></p>
      </div>
      <div className={`${cardClass} flex flex-col justify-between`}>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6b3a3a] dark:text-white/35">💡 Action Suggestion</p>
          <p className="mt-2 text-xs leading-relaxed text-[#6b3a3a] dark:text-white/50">
            <strong className="text-[#2e0a0a] dark:text-white">{top.productName}</strong> in <strong className="text-[#2e0a0a] dark:text-white">{hotCity}</strong> has the highest demand. Consider onboarding a supplier for this product.
          </p>
        </div>
        <div className="mt-2 flex items-center gap-1 text-[10px] text-indigo-500"><Lightbulb className="h-3 w-3" /> High-priority signal</div>
      </div>
    </div>
  )
}

function HeatmapSummary({ data }: { data: HeatmapCell[] }) {
  if (data.length === 0) return null
  const hottest = data[0]
  const categories = [...new Set(data.map((d) => d.category))].length
  const cities = [...new Set(data.map((d) => d.city))].length

  return (
    <div className="mb-4 grid gap-3 sm:grid-cols-3">
      <div className={cardClass}>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6b3a3a] dark:text-white/35">Hottest Zone</p>
        <p className="mt-1 text-base font-extrabold text-[#2e0a0a] dark:text-white">{hottest.category}</p>
        <p className="text-xs text-[#6b3a3a] dark:text-white/40">in {hottest.city} · Score {hottest.heatScore}</p>
      </div>
      <div className={cardClass}>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6b3a3a] dark:text-white/35">Coverage</p>
        <p className="mt-1 text-lg font-extrabold text-[#2e0a0a] dark:text-white">{categories} <span className="text-xs font-normal">categories</span></p>
        <p className="text-lg font-extrabold text-[#2e0a0a] dark:text-white">{cities} <span className="text-xs font-normal">cities</span></p>
      </div>
      <div className={`${cardClass} flex flex-col justify-between`}>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6b3a3a] dark:text-white/35">💡 Action Suggestion</p>
          <p className="mt-2 text-xs leading-relaxed text-[#6b3a3a] dark:text-white/50">
            Focus B2B outreach on <strong className="text-[#2e0a0a] dark:text-white">{hottest.category}</strong> brands targeting <strong className="text-[#2e0a0a] dark:text-white">{hottest.city}</strong> — highest concentration of unmet demand.
          </p>
        </div>
        <div className="mt-2 flex items-center gap-1 text-[10px] text-red-500"><Target className="h-3 w-3" /> Geographic opportunity</div>
      </div>
    </div>
  )
}

function VelocitySummary({ data }: { data: VelocityItem[] }) {
  if (data.length === 0) return null
  const growing = data.filter((d) => d.growthRate > 0)
  const declining = data.filter((d) => d.growthRate < 0)
  const fastest = growing[0]

  return (
    <div className="mb-4 grid gap-3 sm:grid-cols-3">
      <div className={cardClass}>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6b3a3a] dark:text-white/35">Momentum</p>
        <p className="mt-1 text-lg font-extrabold text-emerald-600">{growing.length} <span className="text-xs font-normal text-[#6b3a3a] dark:text-white/35">growing</span></p>
        <p className="text-lg font-extrabold text-red-500">{declining.length} <span className="text-xs font-normal text-[#6b3a3a] dark:text-white/35">declining</span></p>
      </div>
      {fastest && (
        <div className={cardClass}>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6b3a3a] dark:text-white/35">Fastest Rising</p>
          <p className="mt-1 text-base font-extrabold capitalize text-[#2e0a0a] dark:text-white">{fastest.productName}</p>
          <p className="flex items-center gap-1 text-xs font-bold text-emerald-600"><ArrowUpRight className="h-3 w-3" />{fastest.growthRate}% growth</p>
        </div>
      )}
      <div className={`${cardClass} flex flex-col justify-between`}>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6b3a3a] dark:text-white/35">💡 Action Suggestion</p>
          <p className="mt-2 text-xs leading-relaxed text-[#6b3a3a] dark:text-white/50">
            {fastest
              ? <><strong className="text-[#2e0a0a] dark:text-white">{fastest.productName}</strong> is growing fastest — prioritize inventory or reach out to suppliers now before demand peaks.</>
              : 'No strong velocity signals yet. Keep monitoring as more demand data accumulates.'
            }
          </p>
        </div>
        <div className="mt-2 flex items-center gap-1 text-[10px] text-emerald-500"><TrendingUp className="h-3 w-3" /> Velocity alert</div>
      </div>
    </div>
  )
}

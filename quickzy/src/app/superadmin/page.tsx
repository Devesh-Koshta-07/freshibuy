'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Activity, AlertTriangle, BarChart3, Cpu, CreditCard, DollarSign, Eye, Loader2, RefreshCw, Shield, Store, TrendingUp, Users, Wifi, WifiOff } from 'lucide-react'
import toast from 'react-hot-toast'

type PlatformStatsResponse = {
  users?: {
    total?: number
    stores?: number
    deliveryBoys?: number
  }
  orders?: {
    total?: number
    today?: number
  }
  demand?: {
    total?: number
    byStatus?: Record<string, number>
  }
  listings?: {
    pendingReview?: number
  }
  financials?: {
    gmv?: number
    totalCommission?: number
    pendingSettlement?: number
    failedSettlements?: number
  }
}

type EscrowResponse = {
  escrowBalance?: number
}

type TrendingDemand = {
  _id: string
  productName: string
  city: string
  upvoteCount: number
  preorderCount?: number
}

type PendingListingPreview = {
  _id: string
  productName: string
  category: string
  requestedQuantity?: number
  admin?: { name?: string; email?: string }
}

type ServiceHealth = {
  name: string
  endpoint: string
  status: 'healthy' | 'degraded' | 'down'
  responseTimeMs: number
  lastChecked: string
  details?: string
}

type ServicesHealthResponse = {
  services: ServiceHealth[]
  summary: { healthy: number; degraded: number; down: number; total: number }
}

const cardClass =
  'rounded-[1.75rem] border border-white/10 bg-white/[0.05] p-6 shadow-[0_24px_70px_-56px_rgba(0,0,0,0.45)] backdrop-blur-2xl'

const navItems = [
  { href: '/superadmin/ledger', icon: DollarSign, label: 'Financial Ledger', desc: 'Escrow, commissions, settlement control' },
  { href: '/superadmin/stores', icon: Store, label: 'Store Governance', desc: 'Activate, suspend, verify, ban' },
  { href: '/superadmin/users', icon: Users, label: 'User Governance', desc: 'Wallets, reputation, trust actions' },
  { href: '/superadmin/demand-graph', icon: BarChart3, label: 'Demand Graph', desc: 'Demand intelligence and hotspots' },
  { href: '/superadmin/b2b', icon: TrendingUp, label: 'B2B Intelligence', desc: 'Demand signals, heatmap, velocity' },
  { href: '/superadmin/settings', icon: Shield, label: 'Platform Settings', desc: 'Commission rates, feature flags' },
]

export default function SuperAdminDashboard() {
  const [stats, setStats] = useState<PlatformStatsResponse | null>(null)
  const [escrow, setEscrow] = useState<EscrowResponse | null>(null)
  const [trending, setTrending] = useState<TrendingDemand[]>([])
  const [reviewQueue, setReviewQueue] = useState<PendingListingPreview[]>([])
  const [servicesHealth, setServicesHealth] = useState<ServicesHealthResponse | null>(null)
  const [healthLoading, setHealthLoading] = useState(false)
  const [loading, setLoading] = useState(true)

  const fetchServicesHealth = async () => {
    setHealthLoading(true)
    try {
      const res = await fetch('/api/superadmin/services-health', { credentials: 'include' })
      const data = await res.json()
      if (res.ok) setServicesHealth(data)
    } catch {
      // silent
    } finally {
      setHealthLoading(false)
    }
  }

  useEffect(() => {
    const load = async () => {
      try {
        const [statsRes, escrowRes, trendingRes, queueRes] = await Promise.all([
          fetch('/api/superadmin/platform-stats', { credentials: 'include' }),
          fetch('/api/superadmin/escrow-balance', { credentials: 'include' }),
          fetch('/api/demand/trending', { credentials: 'include' }),
          fetch('/api/listing-request/queue?status=pending&limit=4', { credentials: 'include' }),
        ])

        const statsData = await statsRes.json()
        const escrowData = await escrowRes.json()
        const trendingData = await trendingRes.json()
        const queueData = await queueRes.json()

        if (!statsRes.ok) throw new Error(statsData.message || 'Failed to load platform stats')
        if (!escrowRes.ok) throw new Error(escrowData.message || 'Failed to load escrow balance')

        setStats(statsData)
        setEscrow(escrowData)
        setTrending(trendingData.items || [])
        setReviewQueue(queueData.items || [])
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to load superadmin dashboard')
      } finally {
        setLoading(false)
      }
    }

    void load()
    void fetchServicesHealth()

    // Auto-refresh services health every 60 seconds
    const healthInterval = setInterval(() => { void fetchServicesHealth() }, 60000)
    return () => clearInterval(healthInterval)
  }, [])

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-red-300" />
      </div>
    )
  }

  const statCards = [
    { label: 'Buyer accounts', value: stats?.users?.total ?? 0, icon: Users },
    { label: 'Live stores', value: stats?.users?.stores ?? 0, icon: Store },
    { label: 'Orders today', value: stats?.orders?.today ?? 0, icon: TrendingUp },
    { label: 'Total orders', value: stats?.orders?.total ?? 0, icon: BarChart3 },
    { label: 'Pending listings', value: stats?.listings?.pendingReview ?? 0, icon: Eye },
    { label: 'Demand requests', value: stats?.demand?.total ?? 0, icon: TrendingUp },
    { label: 'Escrow balance', value: `₹${Number(escrow?.escrowBalance ?? 0).toLocaleString('en-IN')}`, icon: CreditCard },
    { label: 'GMV captured', value: `₹${Number(stats?.financials?.gmv ?? 0).toLocaleString('en-IN')}`, icon: DollarSign },
  ]

  return (
    <div className="space-y-8">
      <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <div className={cardClass}>
          <div className="inline-flex items-center gap-2 rounded-full border border-red-400/20 bg-red-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.22em] text-red-200">
            <Shield className="h-3.5 w-3.5" />
            Platform Command
          </div>
          <h1 className="mt-4 text-4xl font-black tracking-[-0.055em] text-white">
            Super Admin command center
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-white/55">
            Platform-wide finance, demand governance, store approvals, user trust, and growth levers all flow through
            this layer. This is intentionally not a store-owner dashboard.
          </p>
        </div>

        <div className={cardClass}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/40">Live alerts</p>
          <div className="mt-4 space-y-3">
            <div className="rounded-[1.25rem] border border-white/10 bg-black/20 p-4">
              <p className="text-sm font-semibold text-white">Listings waiting for review</p>
              <p className="mt-1 text-2xl font-black text-red-200">{stats?.listings?.pendingReview ?? 0}</p>
            </div>
            <div className="rounded-[1.25rem] border border-white/10 bg-black/20 p-4">
              <p className="text-sm font-semibold text-white">Pending settlement value</p>
              <p className="mt-1 text-2xl font-black text-amber-200">
                ₹{Number(stats?.financials?.pendingSettlement ?? 0).toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </div>
      </motion.header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card, index) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.04 }}
            className={cardClass}
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/40">{card.label}</p>
              <card.icon className="h-4 w-4 text-red-200" />
            </div>
            <p className="mt-3 text-3xl font-black tracking-[-0.04em] text-white">
              {typeof card.value === 'number' ? card.value.toLocaleString('en-IN') : card.value}
            </p>
          </motion.div>
        ))}
      </div>

      {(Number(stats?.listings?.pendingReview ?? 0) > 10 || Number(stats?.financials?.failedSettlements ?? 0) > 0) && (
        <div className={`${cardClass} border-amber-400/15 bg-amber-500/8`}>
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-200" />
            <div className="text-sm text-amber-100">
              <p className="font-semibold">Attention needed</p>
              <p className="mt-1 text-amber-100/70">
                {Number(stats?.listings?.pendingReview ?? 0) > 10
                  ? `${stats?.listings?.pendingReview ?? 0} listings are waiting for approval. `
                  : ''}
                {Number(stats?.financials?.failedSettlements ?? 0) > 0
                  ? `${stats?.financials?.failedSettlements ?? 0} settlements have failed and may need manual action.`
                  : ''}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        {navItems.map((item, index) => (
          <motion.div key={item.href} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + index * 0.05 }}>
            <Link href={item.href} className={`${cardClass} group block transition hover:-translate-y-0.5 hover:bg-white/[0.07]`}>
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-red-500 to-orange-500">
                  <item.icon className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">{item.label}</h2>
                  <p className="mt-1 text-sm text-white/45">{item.desc}</p>
                </div>
              </div>
            </Link>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
        <section className={cardClass}>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-red-200" />
            <h2 className="text-lg font-bold text-white">Demand snapshot</h2>
          </div>
          <div className="mt-4 space-y-3">
            {trending.slice(0, 5).map((item) => (
              <div key={item._id} className="rounded-[1.25rem] border border-white/10 bg-black/20 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-white">{item.productName}</p>
                    <p className="mt-1 text-xs text-white/45">{item.city}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-red-200">{item.upvoteCount} votes</p>
                    <p className="text-xs text-white/45">{item.preorderCount ?? 0} preorders</p>
                  </div>
                </div>
              </div>
            ))}
            {trending.length === 0 ? (
              <p className="text-sm text-white/45">No demand data yet.</p>
            ) : null}
          </div>
        </section>

        <section className={cardClass}>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-amber-200" />
            <h2 className="text-lg font-bold text-white">Demand status mix</h2>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {Object.entries(stats?.demand?.byStatus ?? {}).map(([status, count]) => (
              <div key={status} className="rounded-[1.25rem] border border-white/10 bg-black/20 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/40">
                  {status.replace('_', ' ')}
                </p>
                <p className="mt-2 text-2xl font-black text-white">{Number(count).toLocaleString('en-IN')}</p>
              </div>
            ))}
            {Object.keys(stats?.demand?.byStatus ?? {}).length === 0 ? (
              <p className="text-sm text-white/45">No demand breakdown available yet.</p>
            ) : null}
          </div>
        </section>
      </div>

      <section className={cardClass}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">Approval Queue</p>
            <h2 className="mt-2 text-lg font-bold text-white">Latest listings waiting review</h2>
          </div>
          <Link
            href="/moderator"
            className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-4 py-2 text-sm font-semibold text-white/85 transition hover:bg-white/[0.08]"
          >
            Open moderator desk
          </Link>
        </div>

        <div className="mt-5 grid gap-3 xl:grid-cols-4">
          {reviewQueue.length ? (
            reviewQueue.map((item) => (
              <div key={item._id} className="rounded-[1.25rem] border border-white/10 bg-black/20 p-4">
                <p className="text-sm font-semibold text-white">{item.productName}</p>
                <p className="mt-1 text-xs text-white/45">{item.category}</p>
                <p className="mt-3 text-xs text-white/55">
                  {item.admin?.name || item.admin?.email || 'Unknown store'}
                  {item.requestedQuantity ? ` • Qty ${item.requestedQuantity}` : ''}
                </p>
              </div>
            ))
          ) : (
            <p className="text-sm text-white/45">No pending listings right now.</p>
          )}
        </div>
      </section>

      {/* ── ML/AI Services Health Monitor ── */}
      <section className={cardClass}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-cyan-200" />
            <h2 className="text-lg font-bold text-white">ML / AI Services Health</h2>
          </div>
          <div className="flex items-center gap-3">
            {servicesHealth?.summary && (
              <div className="flex items-center gap-2">
                {servicesHealth.summary.healthy > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[10px] font-bold text-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {servicesHealth.summary.healthy} Healthy
                  </span>
                )}
                {servicesHealth.summary.degraded > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-[10px] font-bold text-amber-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                    {servicesHealth.summary.degraded} Degraded
                  </span>
                )}
                {servicesHealth.summary.down > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-3 py-1 text-[10px] font-bold text-red-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                    {servicesHealth.summary.down} Down
                  </span>
                )}
              </div>
            )}
            <button
              onClick={() => void fetchServicesHealth()}
              disabled={healthLoading}
              className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-white/85 transition hover:bg-white/[0.08] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {servicesHealth?.services?.map((svc) => {
            const statusColor =
              svc.status === 'healthy'
                ? 'border-emerald-500/20 bg-emerald-500/8'
                : svc.status === 'degraded'
                  ? 'border-amber-500/20 bg-amber-500/8'
                  : 'border-red-500/20 bg-red-500/8'
            const dotColor =
              svc.status === 'healthy'
                ? 'bg-emerald-400'
                : svc.status === 'degraded'
                  ? 'bg-amber-400'
                  : 'bg-red-400'
            const textColor =
              svc.status === 'healthy'
                ? 'text-emerald-200'
                : svc.status === 'degraded'
                  ? 'text-amber-200'
                  : 'text-red-200'
            const StatusIcon = svc.status === 'healthy' ? Wifi : svc.status === 'degraded' ? Activity : WifiOff

            return (
              <div key={svc.name} className={`rounded-[1.25rem] border p-4 ${statusColor}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                    <p className="text-sm font-semibold text-white">{svc.name}</p>
                  </div>
                  <StatusIcon className={`h-4 w-4 ${textColor}`} />
                </div>
                <p className={`mt-2 text-xs font-bold uppercase tracking-wider ${textColor}`}>{svc.status}</p>
                <p className="mt-1 text-xs text-white/45">{svc.details}</p>
                <div className="mt-3 flex items-center justify-between text-[10px] text-white/35">
                  <span>{svc.responseTimeMs}ms</span>
                  <span>{new Date(svc.lastChecked).toLocaleTimeString()}</span>
                </div>
              </div>
            )
          }) ?? (
            <p className="text-sm text-white/45">Loading services health...</p>
          )}
        </div>
      </section>
    </div>
  )
}

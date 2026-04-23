'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Eye,
  Flame,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Shield,
  ShieldAlert,
  TimerReset,
  XCircle,
} from 'lucide-react'
import toast from 'react-hot-toast'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

type ListingRequest = {
  _id: string
  productName: string
  category: string
  description?: string
  price: number
  requestedQuantity?: number
  unit: string
  images: string[]
  status: 'pending' | 'approved' | 'rejected' | 'revision'
  admin: { _id: string; name?: string; email?: string }
  submittedAt: string
  reviewedAt?: string
  reviewNotes?: string
  rejectionReason?: string
  isEscalated?: boolean
}

type ModeratorInsights = {
  summary?: {
    pendingListings?: number
    revisionListings?: number
    approvedToday?: number
    rejectedToday?: number
    flaggedDemandCount?: number
  }
  statusCounts?: Record<string, number>
  pendingByCategory?: Array<{ category: string; count: number }>
  approvalsThisWeek?: Array<{
    date: string
    label: string
    approved: number
    rejected: number
    revision: number
  }>
  flaggedDemands?: Array<{
    _id: string
    productName: string
    category: string
    city: string
    area?: string
    status: string
    upvoteCount: number
    preorderCount: number
    commentCount: number
    reportCount: number
    moderatorFlag?: string
    createdAt: string
  }>
}

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(90,26,119,0.24)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

const statusColors: Record<ListingRequest['status'], string> = {
  pending: 'border-amber-200 bg-amber-500/10 text-amber-800 dark:border-amber-400/20 dark:text-amber-200',
  approved: 'border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200',
  rejected: 'border-red-200 bg-red-500/10 text-red-800 dark:border-red-400/20 dark:text-red-200',
  revision: 'border-blue-200 bg-blue-500/10 text-blue-800 dark:border-blue-400/20 dark:text-blue-200',
}

const actionClasses = {
  approve: {
    active: 'border-emerald-300/40 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/20 dark:text-emerald-300',
    idle: 'border-white/30 bg-white/40 text-[#4a3660] hover:bg-white/60 dark:border-white/10 dark:bg-white/5 dark:text-white/60',
    label: 'Approve',
    icon: CheckCircle2,
  },
  revision: {
    active: 'border-sky-300/40 bg-sky-500/15 text-sky-700 dark:border-sky-400/20 dark:text-sky-300',
    idle: 'border-white/30 bg-white/40 text-[#4a3660] hover:bg-white/60 dark:border-white/10 dark:bg-white/5 dark:text-white/60',
    label: 'Request changes',
    icon: TimerReset,
  },
  reject: {
    active: 'border-red-300/40 bg-red-500/15 text-red-700 dark:border-red-400/20 dark:text-red-300',
    idle: 'border-white/30 bg-white/40 text-[#4a3660] hover:bg-white/60 dark:border-white/10 dark:bg-white/5 dark:text-white/60',
    label: 'Reject',
    icon: XCircle,
  },
} as const

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value)

const compactDateTime = (value?: string) =>
  value
    ? new Date(value).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      })
    : ''

export default function ModeratorDashboard() {
  const [queue, setQueue] = useState<ListingRequest[]>([])
  const [dashboard, setDashboard] = useState<ModeratorInsights | null>(null)
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<ListingRequest | null>(null)
  const [reviewAction, setReviewAction] = useState<'approve' | 'reject' | 'revision' | ''>('')
  const [reviewNotes, setReviewNotes] = useState('')
  const [rejectionReason, setRejectionReason] = useState('')
  const [processing, setProcessing] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [queueRes, dashboardRes] = await Promise.all([
        fetch('/api/listing-request/queue?status=pending&limit=30', { credentials: 'include' }),
        fetch('/api/moderator/dashboard', { credentials: 'include', cache: 'no-store' }),
      ])

      const [queueData, dashboardData] = await Promise.all([
        queueRes.json().catch(() => null),
        dashboardRes.json().catch(() => null),
      ])

      if (!queueRes.ok) throw new Error(queueData?.message || 'Failed to load review queue')
      if (!dashboardRes.ok) throw new Error(dashboardData?.message || 'Failed to load moderator insights')

      const items = Array.isArray(queueData?.items) ? queueData.items : []
      setQueue(items)
      setDashboard(dashboardData)
      setSelected((current) => current ?? items[0] ?? null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load moderator dashboard')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleReview = async () => {
    if (!selected || !reviewAction) return
    if (reviewAction === 'reject' && !rejectionReason.trim()) {
      toast.error('Rejection reason is required.')
      return
    }

    setProcessing(true)
    try {
      const res = await fetch(`/api/listing-request/${selected._id}/review`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: reviewAction,
          reviewNotes: reviewNotes.trim(),
          rejectionReason: rejectionReason.trim(),
        }),
      })

      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.message || 'Review failed')

      toast.success(`Listing ${reviewAction === 'revision' ? 'sent for revision' : `${reviewAction}d`} successfully.`)
      setSelected(null)
      setReviewAction('')
      setReviewNotes('')
      setRejectionReason('')
      void loadData()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to review listing')
    } finally {
      setProcessing(false)
    }
  }

  const approvalsThisWeek = dashboard?.approvalsThisWeek ?? []
  const pendingByCategory = dashboard?.pendingByCategory ?? []
  const flaggedDemands = dashboard?.flaggedDemands ?? []

  const summaryCards = [
    {
      label: 'Pending listings',
      value: Number(dashboard?.summary?.pendingListings ?? 0),
      icon: Shield,
      accent: 'from-amber-500 to-orange-500',
    },
    {
      label: 'Revision backlog',
      value: Number(dashboard?.summary?.revisionListings ?? 0),
      icon: TimerReset,
      accent: 'from-sky-500 to-cyan-500',
    },
    {
      label: 'Approved today',
      value: Number(dashboard?.summary?.approvedToday ?? 0),
      icon: CheckCircle2,
      accent: 'from-emerald-500 to-green-500',
    },
    {
      label: 'Flagged demand items',
      value: Number(dashboard?.summary?.flaggedDemandCount ?? 0),
      icon: ShieldAlert,
      accent: 'from-violet-500 to-fuchsia-500',
    },
  ]

  const backlogSnapshot = useMemo(
    () => [
      { label: 'Pending', value: Number(dashboard?.statusCounts?.pending ?? 0) },
      { label: 'Revision', value: Number(dashboard?.statusCounts?.revision ?? 0) },
      { label: 'Approved', value: Number(dashboard?.statusCounts?.approved ?? 0) },
      { label: 'Rejected', value: Number(dashboard?.statusCounts?.rejected ?? 0) },
    ],
    [dashboard],
  )

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 pb-16 sm:px-6">
      <motion.header
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]"
      >
        <div className={cardClass}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-violet-700/85 dark:text-violet-300/85">
            TRUST AND REVIEW
          </p>
          <h1 className="mt-2 text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] text-[#1a0e2e] dark:text-white">
            Moderator operations with queue, risk, and review context.
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-[#4a3660] dark:text-white/60">
            This console now pulls together approval throughput, review backlog, and flagged community demand so
            moderation feels like an operating system instead of a plain list.
          </p>
        </div>

        <div className={cardClass}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b758a] dark:text-white/40">
            Risk Snapshot
          </p>
          <div className="mt-4 space-y-3">
            <div className="rounded-[1.4rem] border border-red-200/45 bg-red-50/45 p-4 dark:border-red-400/15 dark:bg-red-500/6">
              <p className="text-sm font-semibold text-red-800 dark:text-red-200">Escalated listings in queue</p>
              <p className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-red-900 dark:text-red-100">
                {queue.filter((item) => item.isEscalated).length}
              </p>
            </div>
            <div className="rounded-[1.4rem] border border-violet-200/45 bg-violet-50/45 p-4 dark:border-violet-400/15 dark:bg-violet-500/6">
              <p className="text-sm font-semibold text-violet-800 dark:text-violet-200">Demand reports waiting</p>
              <p className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-violet-900 dark:text-violet-100">
                {Number(dashboard?.summary?.flaggedDemandCount ?? 0)}
              </p>
            </div>
          </div>
        </div>
      </motion.header>

      {loading ? (
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-violet-500" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map((card, index) => (
              <motion.div
                key={card.label}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className={cardClass}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6b758a] dark:text-white/40">
                      {card.label}
                    </p>
                    <p className="mt-3 text-3xl font-extrabold tracking-[-0.04em] text-[#1a0e2e] dark:text-white">
                      {card.value.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className={`grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br ${card.accent} text-white shadow-[0_18px_36px_-24px_rgba(0,0,0,0.38)]`}>
                    <card.icon className="h-5 w-5" />
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
            <section className={cardClass}>
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-violet-500" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b758a] dark:text-white/40">
                    Approvals This Week
                  </p>
                  <h2 className="mt-2 text-xl font-extrabold tracking-[-0.03em] text-[#1a0e2e] dark:text-white">
                    Daily moderation outcomes
                  </h2>
                </div>
              </div>

              <div className="mt-6 h-[280px]">
                {approvalsThisWeek.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={approvalsThisWeek}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.12} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="approved" fill="#10b981" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="revision" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="rejected" fill="#ef4444" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="grid h-full place-items-center rounded-[1.5rem] border border-dashed border-white/30 bg-white/30 text-sm text-[#4a3660] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/45">
                    Review activity will chart here once approvals start landing.
                  </div>
                )}
              </div>
            </section>

            <section className={cardClass}>
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-500" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b758a] dark:text-white/40">
                    Backlog Shape
                  </p>
                  <h2 className="mt-2 text-xl font-extrabold tracking-[-0.03em] text-[#1a0e2e] dark:text-white">
                    Where pending work is clustering
                  </h2>
                </div>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {backlogSnapshot.map((entry) => (
                  <div key={entry.label} className="rounded-[1.35rem] border border-white/30 bg-white/45 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6b758a] dark:text-white/40">
                      {entry.label}
                    </p>
                    <p className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-[#1a0e2e] dark:text-white">
                      {entry.value.toLocaleString('en-IN')}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-5 h-[180px]">
                {pendingByCategory.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={pendingByCategory} layout="vertical" margin={{ left: 12 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.12} />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="category" width={120} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#8b5cf6" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : null}
              </div>
            </section>
          </div>

          <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
            <section className={cardClass}>
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b758a] dark:text-white/40">
                    Review Queue
                  </p>
                  <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-[#1a0e2e] dark:text-white">
                    Pending listing approvals
                  </h2>
                </div>
                <span className="rounded-full border border-amber-200/50 bg-amber-50/60 px-3 py-1 text-xs font-semibold text-amber-800 dark:border-amber-400/20 dark:bg-amber-500/8 dark:text-amber-200">
                  {queue.length} item(s)
                </span>
              </div>

              <div className="grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
                <div className="space-y-3">
                  {queue.length ? (
                    queue.map((item) => (
                      <button
                        key={item._id}
                        onClick={() => setSelected(item)}
                        className={`${cardClass} w-full p-4 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                          selected?._id === item._id ? 'ring-2 ring-violet-400/35' : ''
                        } ${item.isEscalated ? 'border-red-300/40 dark:border-red-400/15' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-base font-bold text-[#1a0e2e] dark:text-white">
                              {item.productName}
                            </p>
                            <p className="mt-1 text-xs text-[#6b758a] dark:text-white/45">
                              {item.category} • {money(item.price)} / {item.unit}
                            </p>
                            <p className="mt-2 text-xs text-[#6b758a] dark:text-white/35">
                              {item.admin?.name || 'Unknown store'}
                              {item.requestedQuantity ? ` • Qty ${item.requestedQuantity}` : ''}
                            </p>
                          </div>
                          <div className="flex flex-col items-end gap-2">
                            <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${statusColors[item.status]}`}>
                              {item.status}
                            </span>
                            {item.isEscalated ? <AlertTriangle className="h-4 w-4 text-red-500" /> : null}
                          </div>
                        </div>
                      </button>
                    ))
                  ) : (
                    <div className={`${cardClass} grid place-items-center py-16 text-center`}>
                      <div>
                        <Shield className="mx-auto h-12 w-12 text-violet-300/40" />
                        <p className="mt-4 text-lg font-semibold text-[#4a3660] dark:text-white/60">Queue is clear</p>
                        <p className="mt-1 text-sm text-[#6b758a] dark:text-white/40">No pending listings need review right now.</p>
                      </div>
                    </div>
                  )}
                </div>

                <AnimatePresence mode="wait">
                  {selected ? (
                    <motion.div
                      key={selected._id}
                      initial={{ opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -16 }}
                      className="rounded-[1.75rem] border border-white/30 bg-white/45 p-5 dark:border-white/10 dark:bg-white/[0.03]"
                    >
                      <div className="flex items-center gap-2">
                        <Eye className="h-4 w-4 text-violet-500" />
                        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#6b758a] dark:text-white/40">
                          Selected review
                        </p>
                      </div>

                      <h3 className="mt-3 text-2xl font-extrabold tracking-[-0.04em] text-[#1a0e2e] dark:text-white">
                        {selected.productName}
                      </h3>

                      <div className="mt-5 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-[1.2rem] border border-white/30 bg-white/55 p-3 dark:border-white/10 dark:bg-white/[0.03]">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6b758a] dark:text-white/40">Category</p>
                          <p className="mt-1 font-semibold text-[#1a0e2e] dark:text-white">{selected.category}</p>
                        </div>
                        <div className="rounded-[1.2rem] border border-white/30 bg-white/55 p-3 dark:border-white/10 dark:bg-white/[0.03]">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6b758a] dark:text-white/40">Commercials</p>
                          <p className="mt-1 font-semibold text-[#1a0e2e] dark:text-white">
                            {money(selected.price)} / {selected.unit}
                          </p>
                          {selected.requestedQuantity ? (
                            <p className="mt-1 text-xs text-[#6b758a] dark:text-white/40">Requested stock: {selected.requestedQuantity}</p>
                          ) : null}
                        </div>
                      </div>

                      {selected.description ? (
                        <div className="mt-4 rounded-[1.2rem] border border-white/30 bg-white/55 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6b758a] dark:text-white/40">Description</p>
                          <p className="mt-2 text-sm leading-6 text-[#4a3660] dark:text-white/60">{selected.description}</p>
                        </div>
                      ) : null}

                      <div className="mt-4 rounded-[1.2rem] border border-white/30 bg-white/55 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6b758a] dark:text-white/40">Submitted by</p>
                        <p className="mt-2 text-sm font-semibold text-[#1a0e2e] dark:text-white">
                          {selected.admin?.name || 'Unknown store'}
                        </p>
                        <p className="mt-1 text-xs text-[#6b758a] dark:text-white/40">{selected.admin?.email || 'No email available'}</p>
                        <p className="mt-2 text-xs text-[#6b758a] dark:text-white/40">{compactDateTime(selected.submittedAt)}</p>
                      </div>

                      {selected.images.length ? (
                        <div className="mt-4">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6b758a] dark:text-white/40">Images</p>
                          <div className="mt-3 flex gap-2 overflow-x-auto">
                            {selected.images.map((image, index) => (
                              <div key={`${image}-${index}`} className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-white/20 bg-white/40 dark:border-white/10 dark:bg-white/5">
                                {image ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={image} alt="" className="h-full w-full object-cover" />
                                ) : (
                                  <div className="grid h-full place-items-center">
                                    <ImageIcon className="h-6 w-6 text-[#6b758a]/30" />
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {(selected.status === 'pending' || selected.status === 'revision') && (
                        <div className="mt-6 space-y-4 border-t border-black/5 pt-6 dark:border-white/10">
                          <div className="grid gap-2 sm:grid-cols-3">
                            {(Object.keys(actionClasses) as Array<keyof typeof actionClasses>).map((key) => {
                              const action = actionClasses[key]
                              const Icon = action.icon
                              const isActive = reviewAction === key

                              return (
                                <button
                                  key={key}
                                  onClick={() => setReviewAction(key)}
                                  className={`flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition ${
                                    isActive ? action.active : action.idle
                                  }`}
                                >
                                  <Icon className="h-4 w-4" />
                                  {action.label}
                                </button>
                              )
                            })}
                          </div>

                          {reviewAction ? (
                            <div className="space-y-3">
                              <textarea
                                value={reviewNotes}
                                onChange={(e) => setReviewNotes(e.target.value)}
                                placeholder="Internal moderation notes or reviewer context..."
                                rows={3}
                                className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#1a0e2e] placeholder:text-[#6b758a] dark:border-white/10 dark:bg-white/5 dark:text-white"
                              />

                              {reviewAction === 'reject' ? (
                                <textarea
                                  value={rejectionReason}
                                  onChange={(e) => setRejectionReason(e.target.value)}
                                  placeholder="What the admin needs to fix or why this cannot go live..."
                                  rows={3}
                                  className="w-full rounded-xl border border-red-200/40 bg-red-50/40 px-4 py-3 text-sm text-red-900 placeholder:text-red-400 dark:border-red-400/10 dark:bg-red-500/5 dark:text-red-200"
                                />
                              ) : null}

                              <button
                                onClick={handleReview}
                                disabled={processing}
                                className="w-full rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-500 py-3 text-sm font-semibold text-white shadow-[0_18px_40px_-26px_rgba(168,85,247,0.62)] transition hover:-translate-y-0.5 disabled:opacity-60"
                              >
                                {processing ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : `Confirm ${reviewAction}`}
                              </button>
                            </div>
                          ) : null}
                        </div>
                      )}
                    </motion.div>
                  ) : (
                    <div className={`${cardClass} grid place-items-center py-16 text-center`}>
                      <div>
                        <Shield className="mx-auto h-12 w-12 text-violet-300/40" />
                        <p className="mt-4 text-lg font-semibold text-[#4a3660] dark:text-white/60">Select a listing to review</p>
                        <p className="mt-1 text-sm text-[#6b758a] dark:text-white/40">Pick an item from the queue to open the moderation panel.</p>
                      </div>
                    </div>
                  )}
                </AnimatePresence>
              </div>
            </section>

            <section className={`${cardClass} space-y-4`}>
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-red-500" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b758a] dark:text-white/40">
                    Flagged Demand
                  </p>
                  <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-[#1a0e2e] dark:text-white">
                    Reports and suspicious requests
                  </h2>
                </div>
              </div>

              {flaggedDemands.length ? (
                <div className="space-y-3">
                  {flaggedDemands.map((item) => (
                    <Link
                      key={item._id}
                      href={`/demand/${item._id}`}
                      className="block rounded-[1.35rem] border border-white/30 bg-white/45 p-4 transition hover:-translate-y-0.5 hover:bg-white/60 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.05]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-base font-bold text-[#1a0e2e] dark:text-white">{item.productName}</p>
                          <p className="mt-1 text-xs text-[#6b758a] dark:text-white/45">
                            {item.category} • {item.area ? `${item.area}, ${item.city}` : item.city}
                          </p>
                        </div>
                        <span className="rounded-full bg-red-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-red-700 dark:text-red-200">
                          {item.reportCount} report{item.reportCount === 1 ? '' : 's'}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#4a3660] dark:text-white/55">
                        <span className="rounded-full bg-white/75 px-2.5 py-1 dark:bg-white/10">
                          {item.upvoteCount} upvotes
                        </span>
                        <span className="rounded-full bg-white/75 px-2.5 py-1 dark:bg-white/10">
                          {item.preorderCount} lock-ins
                        </span>
                        <span className="rounded-full bg-white/75 px-2.5 py-1 dark:bg-white/10">
                          {item.commentCount} comments
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/75 px-2.5 py-1 dark:bg-white/10">
                          <MapPin className="h-3 w-3" />
                          Open thread
                        </span>
                      </div>

                      {item.moderatorFlag ? (
                        <p className="mt-3 rounded-[1rem] border border-red-200/45 bg-red-50/50 px-3 py-2 text-xs leading-5 text-red-800 dark:border-red-400/12 dark:bg-red-500/5 dark:text-red-200">
                          {item.moderatorFlag}
                        </p>
                      ) : null}
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="rounded-[1.35rem] border border-dashed border-white/30 bg-white/30 p-5 text-sm text-[#4a3660] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/45">
                  No flagged demand requests are waiting right now.
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  )
}

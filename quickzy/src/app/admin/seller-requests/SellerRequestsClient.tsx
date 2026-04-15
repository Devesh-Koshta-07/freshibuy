'use client'

import React, { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  BadgeCheck,
  Ban,
  CheckCircle2,
  Clock,
  Handshake,
  Loader2,
  Mail,
  Phone,
  Search,
  ShieldAlert,
  Store,
  ThumbsDown,
} from 'lucide-react'
import toast from 'react-hot-toast'

import PaginationControls from '@/components/admin/PaginationControls'

type SellerRequestStatus = 'pending' | 'approved' | 'rejected'
type ModerationStatus = 'ok' | 'flagged' | 'blocked'

type SellerRequestItem = {
  _id: string
  createdAt?: string
  status?: SellerRequestStatus
  moderation?: { status?: ModerationStatus; reason?: string }
  productName?: string
  productCategory?: string
  productPrice?: string
  productUnit?: string
  availableQuantity?: number
  imageUrls?: string[]
  pickupLocation?: { address?: string }
  commissionOfferPercent?: number
  negotiation?: { counterOfferPercent?: number; counterMessage?: string; sellerAcceptedAt?: string }
  seller?: {
    _id: string
    name?: string
    email?: string
    mobile?: string
    image?: string
    sellerStatus?: { isSuspended?: boolean; isVerified?: boolean; ratingAvg?: number; ratingCount?: number }
  }
}

const QZ_EASE: readonly [number, number, number, number] = [0.22, 1, 0.36, 1]
const SELLER_REQUESTS_PAGE_SIZE = 12

const safeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

function StatusPill({ status }: { status?: SellerRequestStatus }) {
  const base = 'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-sm backdrop-blur'
  if (status === 'approved') {
    return (
      <span className={`${base} border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200`}>
        <CheckCircle2 className="h-3.5 w-3.5" /> Approved
      </span>
    )
  }
  if (status === 'rejected') {
    return (
      <span className={`${base} border-red-200 bg-red-500/10 text-red-800 dark:border-red-400/20 dark:text-red-200`}>
        <ThumbsDown className="h-3.5 w-3.5" /> Rejected
      </span>
    )
  }
  return (
    <span className={`${base} border-white/55 bg-white/60 text-[#335044] dark:border-white/10 dark:bg-white/5 dark:text-white/60`}>
      <Clock className="h-3.5 w-3.5" /> Pending
    </span>
  )
}

function ModerationPill({ status }: { status?: ModerationStatus }) {
  if (!status || status === 'ok') return null
  const base = 'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-sm backdrop-blur'
  if (status === 'flagged') {
    return (
      <span className={`${base} border-amber-200 bg-amber-500/10 text-amber-900 dark:border-amber-400/20 dark:text-amber-100`}>
        <ShieldAlert className="h-3.5 w-3.5" /> Flagged
      </span>
    )
  }
  return (
    <span className={`${base} border-red-200 bg-red-500/10 text-red-800 dark:border-red-400/20 dark:text-red-200`}>
      <Ban className="h-3.5 w-3.5" /> Blocked
    </span>
  )
}

function ModalShell({
  open,
  title,
  subtitle,
  children,
  onClose,
}: {
  open: boolean
  title: string
  subtitle?: string
  children: React.ReactNode
  onClose: () => void
}) {
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[999] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 18, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 18, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.25, ease: QZ_EASE }}
            className="w-full max-w-xl overflow-hidden rounded-3xl border border-white/35 bg-white/70 shadow-[0_30px_90px_-55px_rgba(0,0,0,0.75)] backdrop-blur-2xl dark:border-white/10 dark:bg-[#0b1110]/85"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-black/5 px-6 py-5 dark:border-white/10">
              <h3 className="text-lg font-extrabold tracking-[-0.02em] text-[#052614] dark:text-white">{title}</h3>
              {subtitle ? <p className="mt-1 text-sm text-[#335044] dark:text-white/60">{subtitle}</p> : null}
            </div>
            {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

export default function SellerRequestsClient() {
  const reduceMotion = useReducedMotion()
  const [items, setItems] = useState<SellerRequestItem[]>([])
  const [loading, setLoading] = useState(false)
  const [workingId, setWorkingId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [currentPage, setCurrentPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState<'all' | SellerRequestStatus>('pending')

  const [rejecting, setRejecting] = useState<SellerRequestItem | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [countering, setCountering] = useState<SellerRequestItem | null>(null)
  const [counterPercent, setCounterPercent] = useState('20')
  const [counterMessage, setCounterMessage] = useState('')

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/seller-requests?limit=60', { credentials: 'include' })
      const payload = (await res.json().catch(() => null)) as { items?: SellerRequestItem[]; message?: string } | null
      if (!res.ok) throw new Error(payload?.message || 'Failed to load seller requests')
      setItems(Array.isArray(payload?.items) ? payload!.items : [])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load seller requests')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase()
    return items.filter((r) => {
      const status = (r.status ?? 'pending') as SellerRequestStatus
      if (statusFilter !== 'all' && status !== statusFilter) return false
      if (!q) return true
      const sellerName = safeText(r.seller?.name)
      const sellerEmail = safeText(r.seller?.email)
      const sellerMobile = safeText(r.seller?.mobile)
      const hay = `${safeText(r.productName)} ${safeText(r.productCategory)} ${safeText(r.productPrice)} ${safeText(r.productUnit)} ${sellerName} ${sellerEmail} ${sellerMobile}`.toLowerCase()
      return hay.includes(q)
    })
  }, [items, query, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / SELLER_REQUESTS_PAGE_SIZE))

  useEffect(() => {
    setCurrentPage(1)
  }, [deferredQuery, statusFilter])

  useEffect(() => {
    setCurrentPage((prev) => Math.min(prev, totalPages))
  }, [totalPages])

  const paginated = useMemo(() => {
    const start = (currentPage - 1) * SELLER_REQUESTS_PAGE_SIZE
    return filtered.slice(start, start + SELLER_REQUESTS_PAGE_SIZE)
  }, [currentPage, filtered])

  const totals = useMemo(() => {
    const pending = items.filter((x) => x.status === 'pending').length
    const flagged = items.filter((x) => x.moderation?.status === 'flagged').length
    return { pending, flagged, total: items.length }
  }, [items])

  const patch = async (id: string, body: Record<string, unknown>) => {
    setWorkingId(id)
    try {
      const res = await fetch(`/api/admin/seller-requests/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const payload = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) throw new Error(payload?.message || 'Action failed')
      toast.success('Updated.')
      await loadAll()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Action failed')
    } finally {
      setWorkingId(null)
    }
  }

  const openReject = (r: SellerRequestItem) => {
    setRejecting(r)
    setRejectReason('')
  }

  const openCounter = (r: SellerRequestItem) => {
    setCountering(r)
    const suggested = typeof r.commissionOfferPercent === 'number' && Number.isFinite(r.commissionOfferPercent) ? String(r.commissionOfferPercent) : '20'
    setCounterPercent(suggested)
    setCounterMessage('')
  }

  const closeReject = () => setRejecting(null)
  const closeCounter = () => setCountering(null)

  const submitReject = async () => {
    if (!rejecting) return
    await patch(rejecting._id, { action: 'reject', reason: safeText(rejectReason) })
    setRejecting(null)
  }

  const submitCounter = async () => {
    if (!countering) return
    await patch(countering._id, {
      action: 'counter_offer',
      counter_offer_percentage: safeText(counterPercent),
      message: safeText(counterMessage),
    })
    setCountering(null)
  }

  const shell = 'mx-auto max-w-6xl'
  const panel =
    'mt-8 rounded-[1.9rem] border border-white/35 bg-white/55 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-7'
  const input =
    'h-11 w-full rounded-2xl border border-white/55 bg-white/60 pl-11 pr-4 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur placeholder:text-[#6b8176] focus:outline-none focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45'

  return (
    <div className={shell}>
      <header className="max-w-3xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
          FRESHIBY Admin
        </p>
        <h1 className="mt-2 text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] text-[#052614] dark:text-white sm:text-[2.85rem]">
          Seller Requests
        </h1>
        <p className="mt-3 text-sm leading-7 text-[#335044] dark:text-white/60">
          Review independent seller submissions, negotiate commission, and publish new products to your store.
        </p>
      </header>

      <div className={panel}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b8176] dark:text-white/45" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search product, seller..." className={input} />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full border border-emerald-200 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-800 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
              {totals.total} total · {totals.pending} pending · {totals.flagged} flagged
            </span>

            <div className="hidden items-center gap-2 rounded-2xl border border-white/55 bg-white/55 p-1 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:flex">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'approved', label: 'Approved' },
                  { id: 'rejected', label: 'Rejected' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStatusFilter(t.id)}
                  className={[
                    'rounded-xl px-3 py-2 text-xs font-semibold transition',
                    statusFilter === t.id
                      ? 'bg-emerald-600 text-white shadow-[0_18px_40px_-28px_rgba(16,185,129,0.6)]'
                      : 'text-[#335044] hover:bg-emerald-100/60 dark:text-white/60 dark:hover:bg-emerald-400/10',
                  ].join(' ')}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <motion.button
              type="button"
              whileHover={reduceMotion ? undefined : { y: -1 }}
              whileTap={reduceMotion ? undefined : { scale: 0.98 }}
              onClick={() => void loadAll()}
              className="inline-flex h-11 items-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-4 text-xs font-semibold text-[#0c2c1b] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Refresh'}
            </motion.button>
          </div>
        </div>

        {filtered.length ? (
          <PaginationControls
            currentPage={currentPage}
            pageSize={SELLER_REQUESTS_PAGE_SIZE}
            totalItems={filtered.length}
            itemLabel="requests"
            onPageChange={setCurrentPage}
            className="mt-6"
          />
        ) : null}

        <div className="mt-6 grid gap-4 sm:gap-5">
          {filtered.length ? (
            paginated.map((r) => {
              const status = (r.status ?? 'pending') as SellerRequestStatus
              const moderation = r.moderation?.status
              const counter = r.negotiation?.counterOfferPercent
              const accepted = Boolean(r.negotiation?.sellerAcceptedAt)
              const sellerName = safeText(r.seller?.name) || 'Seller'
              const productName = safeText(r.productName) || 'Product'
              const price = safeText(r.productPrice) || '0'
              const unit = safeText(r.productUnit) || 'unit'
              const qty = typeof r.availableQuantity === 'number' && Number.isFinite(r.availableQuantity) ? r.availableQuantity : 0
              const offer = typeof r.commissionOfferPercent === 'number' && Number.isFinite(r.commissionOfferPercent) ? r.commissionOfferPercent : 0
              const cover = Array.isArray(r.imageUrls) ? r.imageUrls.filter((x) => typeof x === 'string' && x.trim()).slice(0, 4) : []

              return (
                <motion.section
                  key={r._id}
                  whileHover={reduceMotion ? undefined : { y: -2 }}
                  transition={{ duration: 0.25, ease: QZ_EASE }}
                  className="group rounded-[2rem] border border-white/35 bg-white/55 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl transition-all duration-300 hover:bg-emerald-100/55 dark:border-white/10 dark:bg-white/5 dark:hover:bg-emerald-400/10 sm:p-7"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill status={status} />
                        <ModerationPill status={moderation} />
                        {r.seller?.sellerStatus?.isVerified ? (
                          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-500/10 px-3 py-1 text-[11px] font-semibold text-indigo-800 shadow-sm backdrop-blur dark:border-indigo-400/20 dark:text-indigo-200">
                            <BadgeCheck className="h-3.5 w-3.5" /> Verified
                          </span>
                        ) : null}
                      </div>

                      <div className="flex min-w-0 items-center gap-3">
                        <div className="relative h-12 w-12 overflow-hidden rounded-2xl border border-black/5 bg-white shadow-sm dark:border-white/10 dark:bg-white/5">
                          {r.seller?.image ? (
                            <Image src={r.seller.image} alt={sellerName} fill className="object-cover" sizes="48px" />
                          ) : (
                            <div className="grid h-full w-full place-items-center text-sm font-extrabold text-emerald-700 dark:text-emerald-200">
                              {sellerName.slice(0, 1).toUpperCase()}
                            </div>
                          )}
                        </div>

                        <div className="min-w-0">
                          <p className="truncate text-sm font-extrabold text-[#052614] dark:text-white">{productName}</p>
                          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[#6b8176] dark:text-white/45">
                            <span className="inline-flex items-center gap-1.5">
                              <Store className="h-3.5 w-3.5" /> {sellerName}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="text-emerald-700 dark:text-emerald-200">₹{price}</span> / {unit}
                            </span>
                            <span>Qty {qty}</span>
                            <span>{offer}% commission</span>
                          </p>
                        </div>
                      </div>

                      {safeText(r.productCategory) ? (
                        <p className="text-sm font-semibold text-[#335044] dark:text-white/60">
                          Category: <span className="font-extrabold">{safeText(r.productCategory)}</span>
                        </p>
                      ) : null}

                      {safeText(r.pickupLocation?.address) ? (
                        <p className="text-sm font-semibold text-[#335044] dark:text-white/60">
                          Pickup: <span className="font-extrabold">{safeText(r.pickupLocation?.address)}</span>
                        </p>
                      ) : null}

                      {typeof counter === 'number' && Number.isFinite(counter) ? (
                        <div className="rounded-2xl border border-amber-200 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-900 dark:border-amber-400/20 dark:text-amber-100">
                          Counter offer: {counter}%{r.negotiation?.counterMessage ? ` · ${safeText(r.negotiation.counterMessage)}` : ''}
                          {accepted ? (
                            <span className="ml-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-800 dark:text-emerald-200">
                              Accepted
                            </span>
                          ) : (
                            <span className="ml-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">
                              Awaiting seller
                            </span>
                          )}
                        </div>
                      ) : null}

                      {moderation && moderation !== 'ok' && safeText(r.moderation?.reason) ? (
                        <div className="rounded-2xl border border-red-200 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-800 dark:border-red-400/20 dark:text-red-200">
                          Moderation: {safeText(r.moderation?.reason)}
                        </div>
                      ) : null}

                      {cover.length ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {cover.map((url) => (
                            <a
                              key={url}
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="relative h-14 w-14 overflow-hidden rounded-2xl border border-white/55 bg-white/60 shadow-sm transition hover:-translate-y-0.5 dark:border-white/10 dark:bg-white/5"
                              title="Open image"
                            >
                              <Image src={url} alt={productName} fill sizes="56px" className="object-cover" />
                            </a>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-col items-stretch gap-2 sm:flex-row lg:flex-col lg:items-end">
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                        {r.seller?.email ? (
                          <a
                            href={`mailto:${encodeURIComponent(r.seller.email)}`}
                            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-xs font-semibold text-[#052614] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
                          >
                            <Mail className="h-4 w-4" /> Email
                          </a>
                        ) : null}
                        {r.seller?.mobile ? (
                          <a
                            href={`tel:${encodeURIComponent(r.seller.mobile)}`}
                            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-xs font-semibold text-[#052614] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
                          >
                            <Phone className="h-4 w-4" /> Call
                          </a>
                        ) : null}
                      </div>

                      {status === 'pending' ? (
                        <div className="mt-1 grid gap-2 sm:grid-cols-3 lg:grid-cols-1">
                          <motion.button
                            type="button"
                            whileHover={reduceMotion ? undefined : { y: -1 }}
                            whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                            disabled={workingId === r._id}
                            onClick={() => void patch(r._id, { action: 'approve' })}
                            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-5 py-3 text-xs font-semibold text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-70"
                          >
                            {workingId === r._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                            Approve
                          </motion.button>

                          <motion.button
                            type="button"
                            whileHover={reduceMotion ? undefined : { y: -1 }}
                            whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                            disabled={workingId === r._id}
                            onClick={() => openCounter(r)}
                            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-5 py-3 text-xs font-semibold text-[#052614] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 disabled:cursor-not-allowed disabled:opacity-70 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
                          >
                            <Handshake className="h-4 w-4" /> Counter
                          </motion.button>

                          <motion.button
                            type="button"
                            whileHover={reduceMotion ? undefined : { y: -1 }}
                            whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                            disabled={workingId === r._id}
                            onClick={() => openReject(r)}
                            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-500/10 px-5 py-3 text-xs font-semibold text-red-800 shadow-sm backdrop-blur transition hover:bg-red-500/15 disabled:cursor-not-allowed disabled:opacity-70 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200"
                          >
                            <ThumbsDown className="h-4 w-4" /> Reject
                          </motion.button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </motion.section>
              )
            })
          ) : (
            <div className="rounded-[1.65rem] border border-white/55 bg-white/60 p-10 text-center text-sm font-semibold text-[#335044] shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-white/60">
              No seller requests found.
            </div>
          )}
        </div>

        {filtered.length > 1 ? (
          <PaginationControls
            currentPage={currentPage}
            pageSize={SELLER_REQUESTS_PAGE_SIZE}
            totalItems={filtered.length}
            itemLabel="requests"
            onPageChange={setCurrentPage}
            className="mt-6"
          />
        ) : null}
      </div>

      <ModalShell
        open={Boolean(rejecting)}
        title="Reject request"
        subtitle={rejecting ? safeText(rejecting.productName) : undefined}
        onClose={closeReject}
      >
        <div className="space-y-4 px-6 py-6">
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">
              Reason (optional)
            </label>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="mt-2 min-h-[120px] w-full rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none placeholder:text-[#6b8176] focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45"
              placeholder="Why are you rejecting this request?"
              maxLength={500}
            />
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 border-t border-black/5 bg-white/60 px-6 py-5 dark:border-white/10 dark:bg-white/5">
          <button
            type="button"
            onClick={closeReject}
            className="rounded-full border border-white/55 bg-white/60 px-5 py-2.5 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white/80 dark:hover:bg-emerald-400/10"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void submitReject()}
            disabled={!rejecting || workingId === rejecting?._id}
            className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-500/10 px-6 py-2.5 text-sm font-semibold text-red-800 shadow-sm backdrop-blur transition hover:bg-red-500/15 disabled:cursor-not-allowed disabled:opacity-70 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200"
          >
            {rejecting && workingId === rejecting._id ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Reject
          </button>
        </div>
      </ModalShell>

      <ModalShell
        open={Boolean(countering)}
        title="Counter offer commission"
        subtitle={countering ? safeText(countering.productName) : undefined}
        onClose={closeCounter}
      >
        <div className="space-y-4 px-6 py-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">
                Counter offer (%)
              </label>
              <input
                value={counterPercent}
                onChange={(e) => setCounterPercent(e.target.value)}
                inputMode="numeric"
                className="mt-2 w-full rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none placeholder:text-[#6b8176] focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">
                Message (optional)
              </label>
              <textarea
                value={counterMessage}
                onChange={(e) => setCounterMessage(e.target.value)}
                className="mt-2 min-h-[110px] w-full rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none placeholder:text-[#6b8176] focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45"
                placeholder="Explain why / your terms…"
                maxLength={300}
              />
            </div>
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 border-t border-black/5 bg-white/60 px-6 py-5 dark:border-white/10 dark:bg-white/5">
          <button
            type="button"
            onClick={closeCounter}
            className="rounded-full border border-white/55 bg-white/60 px-5 py-2.5 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white/80 dark:hover:bg-emerald-400/10"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void submitCounter()}
            disabled={!countering || workingId === countering?._id}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-green-500 px-6 py-2.5 text-sm font-semibold text-white shadow-[0_18px_36px_-18px_rgba(16,185,129,0.55)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {countering && workingId === countering._id ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Send offer
          </button>
        </div>
      </ModalShell>
    </div>
  )
}


'use client'

import React, { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { BadgeCheck, Ban, Flag, Loader2, Save, Search, ShieldOff, UserX } from 'lucide-react'
import toast from 'react-hot-toast'

import PaginationControls from '@/components/admin/PaginationControls'

type SellerRequestStatus = 'pending' | 'approved' | 'rejected'
type ModerationStatus = 'ok' | 'flagged' | 'blocked'

type SellerStatus = {
  isSuspended?: boolean
  isVerified?: boolean
  ratingAvg?: number
  ratingCount?: number
}

type ModerationRequestItem = {
  _id: string
  status?: SellerRequestStatus
  moderation?: { status?: ModerationStatus; reason?: string }
  productName?: string
  productCategory?: string
  productPrice?: string
  commissionOfferPercent?: number
  createdAt?: string
  seller?: { _id: string; name?: string; email?: string; image?: string; sellerStatus?: SellerStatus }
  store?: { _id: string; name?: string; email?: string; image?: string }
}

const QZ_EASE: readonly [number, number, number, number] = [0.22, 1, 0.36, 1]
const MODERATION_PAGE_SIZE = 12
const safeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

function Pill({
  tone,
  icon: Icon,
  children,
}: {
  tone: string
  icon?: React.ComponentType<{ className?: string }>
  children: React.ReactNode
}) {
  return (
    <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-sm backdrop-blur ${tone}`}>
      {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
      {children}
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

export default function ModerationSellerRequestsClient() {
  const reduceMotion = useReducedMotion()
  const [allowed, setAllowed] = useState<'unknown' | 'yes' | 'no'>('unknown')
  const [loading, setLoading] = useState(false)
  const [workingId, setWorkingId] = useState<string | null>(null)

  const [items, setItems] = useState<ModerationRequestItem[]>([])
  const [platformCommission, setPlatformCommission] = useState('5')
  const [savingCommission, setSavingCommission] = useState(false)

  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [currentPage, setCurrentPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState<'all' | SellerRequestStatus>('all')
  const [moderationFilter, setModerationFilter] = useState<'all' | ModerationStatus>('all')

  const [moderating, setModerating] = useState<{ item: ModerationRequestItem; action: 'flag' | 'block' } | null>(null)
  const [reason, setReason] = useState('')

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [requestsRes, commissionRes] = await Promise.all([
        fetch('/api/admin/moderation/seller-requests?limit=60', { credentials: 'include' }),
        fetch('/api/admin/moderation/platform-commission', { credentials: 'include' }),
      ])

      if (requestsRes.status === 403 || commissionRes.status === 403) {
        setAllowed('no')
        setItems([])
        return
      }

      setAllowed('yes')

      const requestsPayload = (await requestsRes.json().catch(() => null)) as { items?: ModerationRequestItem[]; message?: string } | null
      if (!requestsRes.ok) throw new Error(requestsPayload?.message || 'Failed to load moderation requests')
      setItems(Array.isArray(requestsPayload?.items) ? requestsPayload!.items : [])

      const commissionPayload = (await commissionRes.json().catch(() => null)) as { percent?: number; message?: string } | null
      if (!commissionRes.ok) throw new Error(commissionPayload?.message || 'Failed to load platform commission')
      const percent = typeof commissionPayload?.percent === 'number' && Number.isFinite(commissionPayload.percent) ? commissionPayload.percent : 5
      setPlatformCommission(String(percent))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load moderation panel')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const totals = useMemo(() => {
    const flagged = items.filter((x) => x.moderation?.status === 'flagged').length
    const blocked = items.filter((x) => x.moderation?.status === 'blocked').length
    return { total: items.length, flagged, blocked }
  }, [items])

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase()
    return items.filter((r) => {
      const status = (r.status ?? 'pending') as SellerRequestStatus
      const moderation = (r.moderation?.status ?? 'ok') as ModerationStatus
      if (statusFilter !== 'all' && status !== statusFilter) return false
      if (moderationFilter !== 'all' && moderation !== moderationFilter) return false
      if (!q) return true
      const hay = `${safeText(r.productName)} ${safeText(r.productCategory)} ${safeText(r.productPrice)} ${safeText(r.seller?.name)} ${safeText(r.seller?.email)} ${safeText(r.store?.name)} ${safeText(r.store?.email)}`.toLowerCase()
      return hay.includes(q)
    })
  }, [items, moderationFilter, query, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / MODERATION_PAGE_SIZE))

  useEffect(() => {
    setCurrentPage(1)
  }, [deferredQuery, moderationFilter, statusFilter])

  useEffect(() => {
    setCurrentPage((prev) => Math.min(prev, totalPages))
  }, [totalPages])

  const paginated = useMemo(() => {
    const start = (currentPage - 1) * MODERATION_PAGE_SIZE
    return filtered.slice(start, start + MODERATION_PAGE_SIZE)
  }, [currentPage, filtered])

  const panel =
    'mt-8 rounded-[1.9rem] border border-white/35 bg-white/55 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-7'

  const saveCommission = async () => {
    if (savingCommission) return
    setSavingCommission(true)
    try {
      const res = await fetch('/api/admin/moderation/platform-commission', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ percent: safeText(platformCommission) }),
      })
      const payload = (await res.json().catch(() => null)) as { percent?: number; message?: string } | null
      if (!res.ok) {
        if (res.status === 403) setAllowed('no')
        throw new Error(payload?.message || 'Failed to update commission')
      }
      const next = typeof payload?.percent === 'number' && Number.isFinite(payload.percent) ? payload.percent : Number(platformCommission)
      if (Number.isFinite(next)) setPlatformCommission(String(next))
      toast.success('Platform commission updated.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update commission')
    } finally {
      setSavingCommission(false)
    }
  }

  const patchRequest = async (requestId: string, action: 'flag' | 'block' | 'unflag', patchReason?: string) => {
    setWorkingId(requestId)
    try {
      const res = await fetch(`/api/admin/moderation/seller-requests/${encodeURIComponent(requestId)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason: safeText(patchReason) }),
      })
      const payload = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        if (res.status === 403) setAllowed('no')
        throw new Error(payload?.message || 'Moderation action failed')
      }
      toast.success('Updated.')
      await loadAll()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Moderation action failed')
    } finally {
      setWorkingId(null)
    }
  }

  const patchSeller = async (sellerId: string, action: 'suspend' | 'unsuspend' | 'verify' | 'unverify') => {
    setWorkingId(sellerId)
    try {
      const res = await fetch(`/api/admin/moderation/sellers/${encodeURIComponent(sellerId)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const payload = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        if (res.status === 403) setAllowed('no')
        throw new Error(payload?.message || 'Seller action failed')
      }
      toast.success('Updated.')
      await loadAll()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Seller action failed')
    } finally {
      setWorkingId(null)
    }
  }

  const openModeration = (item: ModerationRequestItem, action: 'flag' | 'block') => {
    setModerating({ item, action })
    setReason('')
  }

  const closeModeration = () => setModerating(null)

  const submitModeration = async () => {
    if (!moderating) return
    await patchRequest(moderating.item._id, moderating.action, reason)
    setModerating(null)
  }

  return (
    <div className="mx-auto max-w-6xl">
      <header className="max-w-3xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
          FRESHIBY Admin
        </p>
        <h1 className="mt-2 text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] text-[#052614] dark:text-white sm:text-[2.85rem]">
          Marketplace Moderation
        </h1>
        <p className="mt-3 text-sm leading-7 text-[#335044] dark:text-white/60">
          Platform-wide controls for the seller marketplace.
        </p>
      </header>

      <div className={panel}>
        {allowed === 'no' ? (
          <div className="rounded-[1.65rem] border border-amber-200 bg-amber-500/10 p-6 text-sm font-semibold text-amber-900 shadow-sm backdrop-blur dark:border-amber-400/20 dark:text-amber-100">
            This panel is restricted to platform admins. Set PLATFORM_ADMIN_EMAILS or PLATFORM_ADMIN_IDS in `.env.local`.
          </div>
        ) : (
          <>
            <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
              <section className="rounded-[1.65rem] border border-white/55 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                <h2 className="text-sm font-extrabold tracking-[-0.02em] text-[#052614] dark:text-white">Platform commission</h2>
                <p className="mt-1 text-sm text-[#335044] dark:text-white/60">Applied per item (0–30%).</p>
                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="flex-1">
                    <label className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">
                      Percent
                    </label>
                    <input
                      value={platformCommission}
                      onChange={(e) => setPlatformCommission(e.target.value)}
                      inputMode="numeric"
                      className="mt-2 h-11 w-full rounded-2xl border border-white/55 bg-white/60 px-4 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none placeholder:text-[#6b8176] focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45"
                    />
                  </div>
                  <motion.button
                    type="button"
                    whileHover={reduceMotion ? undefined : { y: -1 }}
                    whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                    onClick={() => void saveCommission()}
                    disabled={savingCommission}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-5 text-xs font-semibold text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {savingCommission ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save
                  </motion.button>
                </div>
              </section>

              <section className="rounded-[1.65rem] border border-white/55 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                <h2 className="text-sm font-extrabold tracking-[-0.02em] text-[#052614] dark:text-white">Summary</h2>
                <p className="mt-1 text-sm text-[#335044] dark:text-white/60">Monitor suspicious activity signals.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Pill tone="border-emerald-200 bg-emerald-500/10 text-emerald-800 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
                    {totals.total} total
                  </Pill>
                  <Pill
                    tone="border-amber-200 bg-amber-500/10 text-amber-900 shadow-sm dark:border-amber-400/20 dark:text-amber-100"
                    icon={Flag}
                  >
                    {totals.flagged} flagged
                  </Pill>
                  <Pill
                    tone="border-red-200 bg-red-500/10 text-red-800 shadow-sm dark:border-red-400/20 dark:text-red-200"
                    icon={Ban}
                  >
                    {totals.blocked} blocked
                  </Pill>
                </div>
              </section>
            </div>

            <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative w-full lg:max-w-md">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b8176] dark:text-white/45" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search product, seller, store..."
                  className="h-11 w-full rounded-2xl border border-white/55 bg-white/60 pl-11 pr-4 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur placeholder:text-[#6b8176] focus:outline-none focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                  className="h-11 rounded-2xl border border-white/55 bg-white/60 px-4 text-xs font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none transition hover:bg-emerald-100/60 focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
                >
                  <option value="all">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>

                <select
                  value={moderationFilter}
                  onChange={(e) => setModerationFilter(e.target.value as typeof moderationFilter)}
                  className="h-11 rounded-2xl border border-white/55 bg-white/60 px-4 text-xs font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none transition hover:bg-emerald-100/60 focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
                >
                  <option value="all">All moderation</option>
                  <option value="ok">OK</option>
                  <option value="flagged">Flagged</option>
                  <option value="blocked">Blocked</option>
                </select>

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
                pageSize={MODERATION_PAGE_SIZE}
                totalItems={filtered.length}
                itemLabel="requests"
                onPageChange={setCurrentPage}
                className="mt-6"
              />
            ) : null}

            <div className="mt-6 grid gap-4 sm:gap-5">
              {filtered.length ? (
                paginated.map((r) => {
                  const moderation = (r.moderation?.status ?? 'ok') as ModerationStatus
                  const sellerId = r.seller?._id
                  const sellerName = safeText(r.seller?.name) || 'Seller'
                  const storeName = safeText(r.store?.name) || 'Store'
                  const productName = safeText(r.productName) || 'Product'
                  const offer =
                    typeof r.commissionOfferPercent === 'number' && Number.isFinite(r.commissionOfferPercent)
                      ? r.commissionOfferPercent
                      : 0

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
                            {moderation === 'ok' ? (
                              <Pill tone="border-emerald-200 bg-emerald-500/10 text-emerald-800 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
                                OK
                              </Pill>
                            ) : null}
                            {moderation === 'flagged' ? (
                              <Pill
                                tone="border-amber-200 bg-amber-500/10 text-amber-900 shadow-sm dark:border-amber-400/20 dark:text-amber-100"
                                icon={Flag}
                              >
                                Flagged
                              </Pill>
                            ) : null}
                            {moderation === 'blocked' ? (
                              <Pill
                                tone="border-red-200 bg-red-500/10 text-red-800 shadow-sm dark:border-red-400/20 dark:text-red-200"
                                icon={Ban}
                              >
                                Blocked
                              </Pill>
                            ) : null}

                            {r.seller?.sellerStatus?.isSuspended ? (
                              <Pill
                                tone="border-red-200 bg-red-500/10 text-red-800 shadow-sm dark:border-red-400/20 dark:text-red-200"
                                icon={UserX}
                              >
                                Seller suspended
                              </Pill>
                            ) : null}
                            {r.seller?.sellerStatus?.isVerified ? (
                              <Pill
                                tone="border-indigo-200 bg-indigo-500/10 text-indigo-800 shadow-sm dark:border-indigo-400/20 dark:text-indigo-200"
                                icon={BadgeCheck}
                              >
                                Verified seller
                              </Pill>
                            ) : null}
                          </div>

                          <div className="flex min-w-0 items-center gap-3">
                            <div className="relative h-12 w-12 overflow-hidden rounded-2xl border border-black/5 bg-white shadow-sm dark:border-white/10 dark:bg-white/5">
                              {r.seller?.image ? (
                                <Image src={r.seller.image} alt={sellerName} fill sizes="48px" className="object-cover" />
                              ) : (
                                <div className="grid h-full w-full place-items-center text-sm font-extrabold text-emerald-700 dark:text-emerald-200">
                                  {sellerName.slice(0, 1).toUpperCase()}
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-extrabold text-[#052614] dark:text-white">{productName}</p>
                              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[#6b8176] dark:text-white/45">
                                <span>
                                  Seller: <span className="font-extrabold">{sellerName}</span>
                                </span>
                                <span>
                                  Store: <span className="font-extrabold">{storeName}</span>
                                </span>
                                <span>{offer}% commission</span>
                              </p>
                            </div>
                          </div>

                          {moderation !== 'ok' && safeText(r.moderation?.reason) ? (
                            <div className="rounded-2xl border border-amber-200 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-900 dark:border-amber-400/20 dark:text-amber-100">
                              Reason: {safeText(r.moderation?.reason)}
                            </div>
                          ) : null}
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row lg:flex-col lg:items-end">
                          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                            {moderation === 'ok' ? (
                              <>
                                <motion.button
                                  type="button"
                                  whileHover={reduceMotion ? undefined : { y: -1 }}
                                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                                  disabled={workingId === r._id}
                                  onClick={() => openModeration(r, 'flag')}
                                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-amber-200 bg-amber-500/10 px-4 py-3 text-xs font-semibold text-amber-900 shadow-sm backdrop-blur transition hover:bg-amber-500/15 disabled:cursor-not-allowed disabled:opacity-70 dark:border-amber-400/20 dark:text-amber-100"
                                >
                                  <Flag className="h-4 w-4" /> Flag
                                </motion.button>
                                <motion.button
                                  type="button"
                                  whileHover={reduceMotion ? undefined : { y: -1 }}
                                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                                  disabled={workingId === r._id}
                                  onClick={() => openModeration(r, 'block')}
                                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-800 shadow-sm backdrop-blur transition hover:bg-red-500/15 disabled:cursor-not-allowed disabled:opacity-70 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200"
                                >
                                  <Ban className="h-4 w-4" /> Block
                                </motion.button>
                              </>
                            ) : (
                              <motion.button
                                type="button"
                                whileHover={reduceMotion ? undefined : { y: -1 }}
                                whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                                disabled={workingId === r._id}
                                onClick={() => void patchRequest(r._id, 'unflag')}
                                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-xs font-semibold text-[#052614] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 disabled:cursor-not-allowed disabled:opacity-70 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
                              >
                                {workingId === r._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldOff className="h-4 w-4" />}
                                Clear
                              </motion.button>
                            )}
                          </div>

                          {sellerId ? (
                            <div className="mt-1 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                              {r.seller?.sellerStatus?.isSuspended ? (
                                <motion.button
                                  type="button"
                                  whileHover={reduceMotion ? undefined : { y: -1 }}
                                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                                  disabled={workingId === sellerId}
                                  onClick={() => void patchSeller(sellerId, 'unsuspend')}
                                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-xs font-semibold text-[#052614] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 disabled:cursor-not-allowed disabled:opacity-70 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
                                >
                                  {workingId === sellerId ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldOff className="h-4 w-4" />}
                                  Unsuspend
                                </motion.button>
                              ) : (
                                <motion.button
                                  type="button"
                                  whileHover={reduceMotion ? undefined : { y: -1 }}
                                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                                  disabled={workingId === sellerId}
                                  onClick={() => void patchSeller(sellerId, 'suspend')}
                                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-800 shadow-sm backdrop-blur transition hover:bg-red-500/15 disabled:cursor-not-allowed disabled:opacity-70 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200"
                                >
                                  {workingId === sellerId ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserX className="h-4 w-4" />}
                                  Suspend seller
                                </motion.button>
                              )}

                              {r.seller?.sellerStatus?.isVerified ? (
                                <motion.button
                                  type="button"
                                  whileHover={reduceMotion ? undefined : { y: -1 }}
                                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                                  disabled={workingId === sellerId}
                                  onClick={() => void patchSeller(sellerId, 'unverify')}
                                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-xs font-semibold text-[#052614] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 disabled:cursor-not-allowed disabled:opacity-70 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
                                >
                                  {workingId === sellerId ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldOff className="h-4 w-4" />}
                                  Remove verify
                                </motion.button>
                              ) : (
                                <motion.button
                                  type="button"
                                  whileHover={reduceMotion ? undefined : { y: -1 }}
                                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                                  disabled={workingId === sellerId}
                                  onClick={() => void patchSeller(sellerId, 'verify')}
                                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-500/10 px-4 py-3 text-xs font-semibold text-indigo-800 shadow-sm backdrop-blur transition hover:bg-indigo-500/15 disabled:cursor-not-allowed disabled:opacity-70 dark:border-indigo-400/20 dark:text-indigo-200"
                                >
                                  {workingId === sellerId ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
                                  Verify seller
                                </motion.button>
                              )}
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
          </>
        )}
      </div>

      <ModalShell
        open={Boolean(moderating)}
        title={moderating?.action === 'block' ? 'Block request' : 'Flag request'}
        subtitle={moderating ? safeText(moderating.item.productName) : undefined}
        onClose={closeModeration}
      >
        <div className="space-y-4 px-6 py-6">
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">
              Reason (optional)
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-2 min-h-[120px] w-full rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none placeholder:text-[#6b8176] focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45"
              placeholder="Why are you flagging / blocking this request?"
              maxLength={600}
            />
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 border-t border-black/5 bg-white/60 px-6 py-5 dark:border-white/10 dark:bg-white/5">
          <button
            type="button"
            onClick={closeModeration}
            className="rounded-full border border-white/55 bg-white/60 px-5 py-2.5 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white/80 dark:hover:bg-emerald-400/10"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void submitModeration()}
            disabled={!moderating || (workingId != null && workingId === moderating?.item._id)}
            className={[
              'inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold shadow-sm backdrop-blur transition disabled:cursor-not-allowed disabled:opacity-70',
              moderating?.action === 'block'
                ? 'border-red-200 bg-red-500/10 text-red-800 hover:bg-red-500/15 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200'
                : 'border-amber-200 bg-amber-500/10 text-amber-900 hover:bg-amber-500/15 dark:border-amber-400/20 dark:text-amber-100',
            ].join(' ')}
          >
            {moderating && workingId === moderating.item._id ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {moderating?.action === 'block' ? 'Block' : 'Flag'}
          </button>
        </div>
      </ModalShell>
    </div>
  )
}

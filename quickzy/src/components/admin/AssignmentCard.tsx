'use client'

import { motion, useReducedMotion } from 'framer-motion'
import {
  BadgeIndianRupee,
  CheckCircle2,
  Clock3,
  MapPin,
  Navigation,
  Package2,
  Phone,
  User2,
  XCircle,
} from 'lucide-react'

type AssignmentCardProps = {
  assignment: {
    _id: string
    status: 'broadcasted' | 'assigned' | 'completed'
    canAccept?: boolean
    createdAt?: string
    order: {
      _id: string
      totalAmount?: number
      paymentMethod?: 'cod' | 'online'
      items?: Array<{ quantity?: number }>
      address?: {
        fullName?: string
        mobile?: string
        city?: string
        state?: string
        pincode?: string
        fullAddress?: string
      }
      user?: {
        name?: string
        mobile?: string
      }
    }
  }
  busyAction?: 'accept' | 'reject' | null
  onAccept: () => void
  onReject: () => void
  /** Distance in kilometers from delivery boy's current location */
  distanceKm?: number | null
  /** Whether this is the closest assignment */
  isClosest?: boolean
}

const safeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const money = (amount: number) =>
  `${'\u20B9'}${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.max(0, amount))}`

const orderNumberFromId = (id: string) => {
  const tail = id.slice(-6)
  const numeric = Number.parseInt(tail, 16)
  const stable = Number.isFinite(numeric) ? numeric % 100000 : 0
  return `#QZ${String(stable).padStart(5, '0')}`
}

const formatDateTimeUTC = (value?: string) => {
  if (!value) return 'Just now'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Just now'

  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  }).format(date)
}

const formatDistanceBadge = (km?: number | null) => {
  if (typeof km !== 'number' || !Number.isFinite(km)) return null
  if (km < 1) return `${Math.max(50, Math.round(km * 1000))} m away`
  return `${km.toFixed(km >= 10 ? 0 : 1)} km away`
}

export default function AssignmentCard({
  assignment,
  busyAction,
  onAccept,
  onReject,
  distanceKm,
  isClosest,
}: AssignmentCardProps) {
  const reduceMotion = useReducedMotion()
  const orderId = safeText(assignment.order?._id) || assignment._id
  const orderNumber = orderNumberFromId(orderId)
  const customerName =
    safeText(assignment.order?.user?.name) || safeText(assignment.order?.address?.fullName) || 'Freshiby Customer'
  const mobile = safeText(assignment.order?.user?.mobile) || safeText(assignment.order?.address?.mobile) || 'N/A'
  const fullAddress =
    safeText(assignment.order?.address?.fullAddress) ||
    [
      safeText(assignment.order?.address?.city),
      safeText(assignment.order?.address?.state),
      safeText(assignment.order?.address?.pincode),
    ]
      .filter(Boolean)
      .join(', ')
  const itemCount = (assignment.order?.items ?? []).reduce((sum, item) => sum + Math.max(1, item.quantity ?? 1), 0)
  const totalAmount = typeof assignment.order?.totalAmount === 'number' ? assignment.order.totalAmount : 0
  const isAssigned = assignment.status === 'assigned'
  const canAccept = isAssigned || assignment.canAccept !== false

  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.42, ease: [0.22, 1, 0.36, 1] }}
      className="group relative overflow-hidden rounded-[2rem] border border-white/35 bg-white/55 p-5 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl transition-all duration-300 hover:-translate-y-0.5 hover:bg-emerald-100/55 dark:border-white/10 dark:bg-white/5 dark:hover:bg-emerald-400/10 sm:p-6"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.16),transparent_30%),radial-gradient(circle_at_bottom_left,rgba(163,230,53,0.10),transparent_26%)] opacity-90" />

      <div className="relative">
        <div className="flex flex-col gap-4 border-b border-black/5 pb-5 dark:border-white/10 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/80 dark:text-emerald-300/80">
              Delivery Request
            </p>
            <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">
              {orderNumber}
            </h3>
            <p className="mt-2 inline-flex items-center gap-2 text-xs font-semibold text-[#6b8176] dark:text-white/45">
              <Clock3 className="h-4 w-4 text-emerald-700/70 dark:text-emerald-200/60" />
              {formatDateTimeUTC(assignment.createdAt)}
            </p>

            {/* Distance badge */}
            {formatDistanceBadge(distanceKm) && (
              <div className="mt-2 flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 shadow-sm dark:border-sky-400/20 dark:text-sky-200">
                  <Navigation className="h-3 w-3" />
                  {formatDistanceBadge(distanceKm)}
                </span>
                {isClosest && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-500/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200">
                    Closest
                  </span>
                )}
              </div>
            )}
          </div>

          <span
            className={[
              'inline-flex items-center gap-2 self-start rounded-full border px-3 py-1 text-[11px] font-semibold shadow-sm backdrop-blur',
              isAssigned
                ? 'border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200'
                : 'border-white/60 bg-white/60 text-[#335044] dark:border-white/10 dark:bg-white/5 dark:text-white/70',
            ].join(' ')}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${isAssigned ? 'bg-emerald-500' : 'bg-amber-400'}`} />
            {isAssigned ? 'Accepted' : 'Awaiting Response'}
          </span>
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="rounded-[1.65rem] border border-white/55 bg-white/60 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:p-5">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-2xl border border-white/55 bg-white/60 text-emerald-700 shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-emerald-200">
                <MapPin className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                  Drop Address
                </p>
                <p className="mt-2 text-sm font-semibold leading-6 text-[#052614] dark:text-white">
                  {fullAddress || 'Address unavailable'}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-[1.65rem] border border-white/55 bg-white/60 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
              Delivery Snapshot
            </p>
            <div className="mt-4 space-y-3 text-sm font-semibold text-[#052614] dark:text-white">
              <p className="flex items-center gap-3">
                <User2 className="h-4 w-4 text-emerald-700/70 dark:text-emerald-200/60" />
                <span className="truncate">{customerName}</span>
              </p>
              <p className="flex items-center gap-3">
                <Phone className="h-4 w-4 text-emerald-700/70 dark:text-emerald-200/60" />
                <span>{mobile}</span>
              </p>
              <p className="flex items-center gap-3">
                <Package2 className="h-4 w-4 text-emerald-700/70 dark:text-emerald-200/60" />
                <span>{itemCount || 1} item{itemCount === 1 ? '' : 's'}</span>
              </p>
              <p className="flex items-center gap-3">
                <BadgeIndianRupee className="h-4 w-4 text-emerald-700/70 dark:text-emerald-200/60" />
                <span>{money(totalAmount)}</span>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={onAccept}
            disabled={Boolean(busyAction) || !canAccept}
            className={[
              'inline-flex flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold shadow-sm transition',
              Boolean(busyAction) || !canAccept
                ? 'cursor-not-allowed border border-emerald-200 bg-emerald-500/10 text-emerald-800/70 dark:border-emerald-400/20 dark:text-emerald-200/60'
                : 'bg-gradient-to-r from-emerald-600 to-green-500 text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] hover:-translate-y-0.5 hover:shadow-[0_28px_58px_-30px_rgba(16,185,129,0.72)]',
            ].join(' ')}
          >
            <CheckCircle2 className="h-4 w-4" />
            {isAssigned ? 'Accepted' : !canAccept ? 'At Route Capacity' : busyAction === 'accept' ? 'Accepting...' : 'Accept Request'}
          </button>

          <button
            type="button"
            onClick={onReject}
            disabled={Boolean(busyAction) || isAssigned}
            className={[
              'inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-sm transition',
              Boolean(busyAction) || isAssigned
                ? 'cursor-not-allowed border-white/55 bg-white/55 text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white/40'
                : 'border-red-200 bg-red-500/10 text-red-800 hover:-translate-y-0.5 hover:bg-red-500/15 dark:border-red-400/20 dark:text-red-200',
            ].join(' ')}
          >
            <XCircle className="h-4 w-4" />
            {busyAction === 'reject' ? 'Rejecting...' : 'Reject'}
          </button>
        </div>

        {!isAssigned && !canAccept ? (
          <p className="mt-3 text-xs font-semibold text-[#6b8176] dark:text-white/45">
            You can still see this request, but your active route is at capacity right now. Complete one stop before accepting another request.
          </p>
        ) : null}
      </div>
    </motion.article>
  )
}

'use client'

import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowUpDown,
  Ban,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  CreditCard,
  Filter,
  Leaf,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  RefreshCcw,
  Search,
  Truck,
  User2,
  UserPlus,
  X,
} from 'lucide-react'
import toast from 'react-hot-toast'

import PaginationControls from '@/components/admin/PaginationControls'
import { REALTIME_EVENTS } from '@/lib/realtimeEvents'
import { getSocket } from '@/lib/socket'

type OrderStatus = 'pending' | 'preparing' | 'packed' | 'out for delivery' | 'delivered' | 'cancelled'

type PlainOrderItem = {
  groceryId?: string
  name?: string
  price?: string
  unit?: string
  image?: string
  quantity?: number
  category?: string
}

type PlainOrder = {
  _id: string
  orderNumber: string
  createdAtLabel: string
  createdAtMs: number
  assignmentId?: string | null
  paymentMethod?: 'cod' | 'online'
  isPaid?: boolean
  status?: OrderStatus
  totalAmount?: number
  customer?: {
    _id?: string
    name?: string
    email?: string
    mobile?: string
    image?: string
  }
  assignedDeliveryBoy?: {
    _id?: string
    name?: string
    mobile?: string
    image?: string
    isOnline?: boolean
  } | null
  address?: {
    fullName?: string
    mobile?: string
    city?: string
    state?: string
    pincode?: string
    fullAddress?: string
  }
  items: PlainOrderItem[]
}

type DeliveryPartnerCandidate = {
  id: string
  name: string
  mobile?: string
  image?: string
  isOnline?: boolean
  latitude: number
  longitude: number
  distanceMeters?: number | null
}

type DeliveryPartnersResponse = {
  assignedDeliveryBoy?: PlainOrder['assignedDeliveryBoy']
  candidates?: DeliveryPartnerCandidate[]
  radiusKm?: number
}

type DeliveryPartnerPresencePayload = {
  deliveryBoyId?: string
  isOnline?: boolean
}

const QZ_EASE: readonly [number, number, number, number] = [0.22, 1, 0.36, 1]
const ORDERS_PAGE_SIZE = 12

const safeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const parsePrice = (value: unknown) => {
  if (typeof value !== 'string') return 0
  const numeric = Number(value.replace(/[^\d.-]/g, '').trim())
  return Number.isFinite(numeric) ? numeric : 0
}

const money = (amount: number) =>
  `${'\u20B9'}${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.max(0, amount))}`

const formatDistance = (distanceMeters?: number | null) => {
  if (typeof distanceMeters !== 'number' || !Number.isFinite(distanceMeters) || distanceMeters <= 0) return null
  if (distanceMeters < 1000) return `${distanceMeters} m away`
  return `${(distanceMeters / 1000).toFixed(distanceMeters >= 10000 ? 0 : 1)} km away`
}

const STATUS_OPTIONS: Array<{ value: OrderStatus; label: string; dot: string }> = [
  { value: 'pending', label: 'Pending', dot: 'bg-amber-400' },
  { value: 'preparing', label: 'Preparing', dot: 'bg-lime-400' },
  { value: 'packed', label: 'Packed', dot: 'bg-emerald-400' },
  { value: 'out for delivery', label: 'Out for Delivery', dot: 'bg-emerald-500' },
  { value: 'delivered', label: 'Delivered', dot: 'bg-emerald-600' },
  { value: 'cancelled', label: 'Cancelled', dot: 'bg-red-500' },
]

const stageIndex = (status: OrderStatus) => {
  switch (status) {
    case 'pending':
      return 0
    case 'preparing':
      return 1
    case 'packed':
      return 2
    case 'out for delivery':
      return 3
    case 'delivered':
      return 4
    case 'cancelled':
    default:
      return 0
  }
}

const paymentBadge = (order: PlainOrder) => {
  const isPaid = Boolean(order.isPaid)
  const status = (order.status ?? 'pending') as OrderStatus

  if (status === 'cancelled' && isPaid && order.paymentMethod === 'online') {
    return {
      label: 'Refunded',
      pill: 'border-white/60 bg-white/55 text-[#2c3e36] dark:border-white/10 dark:bg-white/5 dark:text-white/70',
      dot: 'bg-white/70',
    }
  }

  if (isPaid) {
    return {
      label: 'Paid',
      pill: 'border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200',
      dot: 'bg-emerald-500',
    }
  }

  return {
    label: 'Unpaid',
    pill: 'border-red-200 bg-red-500/10 text-red-800 dark:border-red-400/20 dark:text-red-200',
    dot: 'bg-red-500',
  }
}

function StatusDropdown({
  value,
  onChange,
  disabled,
  changed,
}: {
  value: OrderStatus
  onChange: (next: OrderStatus) => void
  disabled?: boolean
  changed?: boolean
}) {
  const reduceMotion = useReducedMotion()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      const target = e.target as Node | null
      if (!target || !ref.current) return
      if (!ref.current.contains(target)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const current = STATUS_OPTIONS.find((o) => o.value === value) ?? STATUS_OPTIONS[0]!

  return (
    <div ref={ref} className="relative w-full sm:w-auto">
      <motion.button
        type="button"
        whileHover={disabled || reduceMotion ? undefined : { y: -1 }}
        whileTap={disabled || reduceMotion ? undefined : { scale: 0.98 }}
        onClick={() => setOpen((prev) => !prev)}
        disabled={disabled}
        className={[
          'inline-flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-sm font-semibold shadow-sm backdrop-blur transition-all',
          'bg-white/60 text-[#0c2c1b] hover:bg-emerald-100/60 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10',
          changed ? 'border-emerald-400/70 ring-2 ring-emerald-400/25' : 'border-white/55 dark:border-white/10',
          disabled ? 'opacity-60' : '',
        ].join(' ')}
      >
        <span className="inline-flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${current.dot}`} />
          {current.label}
        </span>
        <ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} />
      </motion.button>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: reduceMotion ? 0 : 0.18, ease: QZ_EASE }}
            className="absolute right-0 z-30 mt-2 w-full overflow-hidden rounded-2xl border border-white/55 bg-white/75 shadow-[0_20px_70px_-44px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-[#0b1110]/85 sm:w-56"
          >
            <div className="p-1">
              {STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value)
                    setOpen(false)
                  }}
                  className={[
                    'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-semibold transition',
                    opt.value === value
                      ? 'bg-emerald-500/12 text-emerald-900 dark:text-emerald-100'
                      : 'text-[#0c2c1b] hover:bg-black/5 dark:text-white/80 dark:hover:bg-emerald-400/10',
                  ].join(' ')}
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${opt.dot}`} />
                  <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                </button>
              ))}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

function DeliveryProgress({ status }: { status: OrderStatus }) {
  const reduceMotion = useReducedMotion()
  const cancelled = status === 'cancelled'
  const index = stageIndex(status)
  const steps = [
    { label: 'Pending', Icon: ClipboardCheck },
    { label: 'Preparing', Icon: ClipboardCheck },
    { label: 'Packed', Icon: Package },
    { label: 'Out for Delivery', Icon: Truck },
    { label: 'Delivered', Icon: CheckCircle2 },
  ] as const

  const progress = cancelled ? 0 : Math.min(100, Math.max(0, (index / (steps.length - 1)) * 100))

  return (
    <div className="rounded-[1.65rem] border border-white/55 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
            Delivery Status
          </p>
          <p className="mt-2 text-sm font-semibold tracking-[-0.02em] text-[#0c2c1b] dark:text-white">
            {cancelled ? 'Cancelled' : steps[Math.min(index, steps.length - 1)]?.label ?? 'Pending'}
          </p>
        </div>
        <span
          className={[
            'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-sm backdrop-blur',
            cancelled
              ? 'border-red-200 bg-red-500/10 text-red-800 dark:border-red-400/20 dark:text-red-200'
              : 'border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200',
          ].join(' ')}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${cancelled ? 'bg-red-500' : 'bg-emerald-500'}`} />
          {cancelled ? 'Stopped' : `${Math.round(progress)}%`}
        </span>
      </div>

      <div className="mt-4 sm:hidden">
        <div className="h-2 w-full overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
          <motion.div
            initial={reduceMotion ? undefined : { width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: reduceMotion ? 0 : 0.8, ease: QZ_EASE }}
            className={`h-full rounded-full ${cancelled ? 'bg-red-500/60' : 'bg-gradient-to-r from-emerald-600 to-lime-500'}`}
          />
        </div>
      </div>

      <div className="mt-5 hidden sm:block">
        <div className="relative">
          <div className="absolute left-6 right-6 top-6 h-1.5 rounded-full bg-black/5 dark:bg-white/10" />
          <motion.div
            className={`absolute left-6 top-6 h-1.5 origin-left rounded-full ${
              cancelled ? 'bg-red-500/55' : 'bg-gradient-to-r from-emerald-600 via-emerald-500 to-lime-500'
            } shadow-[0_16px_34px_-26px_rgba(16,185,129,0.7)]`}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: progress / 100 }}
            transition={{ duration: reduceMotion ? 0 : 1.1, ease: QZ_EASE }}
            style={{ right: 24, transformOrigin: 'left' }}
          />

          <div className="grid grid-cols-5 gap-2">
            {steps.map((step, stepIndex) => {
              const done = !cancelled && stepIndex <= index
              const active = !cancelled && stepIndex === index
              return (
                <div key={step.label} className="flex flex-col items-center gap-2 text-center">
                  <div
                    className={[
                      'grid h-12 w-12 place-items-center rounded-2xl border shadow-sm transition',
                      done
                        ? 'border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200'
                        : cancelled
                          ? 'border-red-200 bg-red-500/10 text-red-700 dark:border-red-400/20 dark:text-red-200'
                          : 'border-white/55 bg-white/55 text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white/55',
                      active ? 'ring-2 ring-emerald-400/35' : '',
                    ].join(' ')}
                  >
                    <step.Icon className="h-5 w-5" />
                  </div>
                  <p
                    className={[
                      'text-[11px] font-semibold leading-snug',
                      done ? 'text-[#0c2c1b] dark:text-white' : 'text-[#6b8176] dark:text-white/45',
                    ].join(' ')}
                  >
                    {step.label}
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

function PartnerPickerModal({
  open,
  order,
  candidates,
  radiusKm,
  loading,
  assigningPartnerId,
  onClose,
  onAssign,
}: {
  open: boolean
  order: PlainOrder | null
  candidates: DeliveryPartnerCandidate[]
  radiusKm?: number | null
  loading: boolean
  assigningPartnerId: string | null
  onClose: () => void
  onAssign: (partnerId: string) => void
}) {
  const reduceMotion = useReducedMotion()

  if (!open || !order) return null

  const assignedPartner = order.assignedDeliveryBoy

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.18 }}
        className="fixed inset-0 z-[90] bg-[#02130b]/50 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.98 }}
          transition={{ duration: reduceMotion ? 0 : 0.22, ease: QZ_EASE }}
          className="mx-auto mt-16 w-[92%] max-w-3xl rounded-[2rem] border border-white/35 bg-white/70 p-6 shadow-[0_40px_120px_-56px_rgba(7,26,19,0.65)] backdrop-blur-2xl dark:border-white/10 dark:bg-[#0b1110]/88 sm:mt-24 sm:p-7"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-4 border-b border-black/5 pb-5 dark:border-white/10">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
                Delivery Control
              </p>
              <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">
                Assign Partner for {order.orderNumber}
              </h3>
              <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
                Pick a delivery boy manually. The order will immediately reflect the new partner on this dashboard.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/55 bg-white/60 text-[#335044] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white/70 dark:hover:bg-emerald-400/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-5 rounded-[1.65rem] border border-white/55 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
              Current Partner
            </p>
            {assignedPartner ? (
              <div className="mt-4 flex items-center gap-4">
                <div className="relative h-12 w-12 overflow-hidden rounded-2xl border border-white/55 bg-white/70 shadow-sm dark:border-white/10 dark:bg-white/5">
                  {assignedPartner.image ? (
                    <Image src={assignedPartner.image} alt={assignedPartner.name ?? 'Delivery partner'} fill sizes="48px" className="object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-sm font-extrabold text-emerald-700 dark:text-emerald-200">
                      {(assignedPartner.name?.[0] ?? 'D').toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#052614] dark:text-white">
                    {assignedPartner.name ?? 'Delivery Boy'}
                  </p>
                  <p className="mt-1 text-xs text-[#6b8176] dark:text-white/45">{assignedPartner.mobile ?? 'No phone saved'}</p>
                </div>
                <span
                  className={[
                    'ml-auto inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-sm backdrop-blur',
                    assignedPartner.isOnline
                      ? 'border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200'
                      : 'border-white/55 bg-white/60 text-[#335044] dark:border-white/10 dark:bg-white/5 dark:text-white/70',
                  ].join(' ')}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${assignedPartner.isOnline ? 'bg-emerald-500' : 'bg-white/70'}`} />
                  {assignedPartner.isOnline ? 'Online' : 'Offline'}
                </span>
              </div>
            ) : (
              <p className="mt-4 text-sm leading-7 text-[#335044] dark:text-white/60">
                No delivery partner is assigned yet. Choose one below to lock the order to a rider.
              </p>
            )}
          </div>

          <div className="mt-5">
            <div className="flex items-end justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                Available Partners
              </p>
              {typeof radiusKm === 'number' ? (
                <p className="text-[11px] font-semibold text-[#6b8176] dark:text-white/45">
                  Online within {radiusKm} km of store
                </p>
              ) : null}
            </div>

            {loading ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-28 animate-pulse rounded-[1.6rem] border border-white/35 bg-white/55 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5"
                  />
                ))}
              </div>
            ) : candidates.length ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {candidates.map((candidate) => {
                  const isAssigned = Boolean(assignedPartner?._id && assignedPartner._id === candidate.id)
                  const distanceLabel = formatDistance(candidate.distanceMeters)

                  return (
                    <div
                      key={candidate.id}
                      className="rounded-[1.6rem] border border-white/35 bg-white/55 p-4 shadow-sm backdrop-blur transition hover:bg-emerald-100/55 dark:border-white/10 dark:bg-white/5 dark:hover:bg-emerald-400/10"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative h-11 w-11 overflow-hidden rounded-2xl border border-white/55 bg-white/70 shadow-sm dark:border-white/10 dark:bg-white/5">
                          {candidate.image ? (
                            <Image src={candidate.image} alt={candidate.name} fill sizes="44px" className="object-cover" />
                          ) : (
                            <div className="grid h-full w-full place-items-center text-sm font-extrabold text-emerald-700 dark:text-emerald-200">
                              {(candidate.name?.[0] ?? 'D').toUpperCase()}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#052614] dark:text-white">{candidate.name}</p>
                          <p className="mt-1 text-xs text-[#6b8176] dark:text-white/45">{candidate.mobile ?? 'No phone saved'}</p>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={[
                              'inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[10px] font-semibold',
                              candidate.isOnline
                                ? 'border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200'
                                : 'border-white/55 bg-white/60 text-[#335044] dark:border-white/10 dark:bg-white/5 dark:text-white/70',
                            ].join(' ')}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${candidate.isOnline ? 'bg-emerald-500' : 'bg-white/70'}`} />
                            {candidate.isOnline ? 'Online' : 'Offline'}
                          </span>
                          {distanceLabel ? (
                            <span className="inline-flex items-center gap-2 rounded-full border border-white/55 bg-white/60 px-2.5 py-1 text-[10px] font-semibold text-[#335044] dark:border-white/10 dark:bg-white/5 dark:text-white/70">
                              {distanceLabel}
                            </span>
                          ) : null}
                        </div>

                        <button
                          type="button"
                          onClick={() => onAssign(candidate.id)}
                          disabled={Boolean(assigningPartnerId)}
                          className={[
                            'inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-2 text-xs font-semibold shadow-sm transition',
                            Boolean(assigningPartnerId)
                              ? 'cursor-not-allowed border border-white/55 bg-white/55 text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white/40'
                              : isAssigned
                                ? 'border border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200'
                                : 'bg-gradient-to-r from-emerald-600 to-green-500 text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] hover:-translate-y-0.5 hover:shadow-[0_28px_58px_-30px_rgba(16,185,129,0.72)]',
                          ].join(' ')}
                        >
                          {assigningPartnerId === candidate.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                          {isAssigned ? 'Assigned' : 'Assign'}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="mt-4 rounded-[1.6rem] border border-white/35 bg-white/55 p-5 text-sm leading-7 text-[#335044] shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-white/60">
                No delivery partners are currently available for manual assignment.
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}

export default function ManageOrdersClient({
  viewerId,
  viewerRole,
  orders,
  errorMessage,
}: {
  viewerId: string
  viewerRole: 'admin'
  orders: PlainOrder[]
  errorMessage?: string | null
}) {
  const reduceMotion = useReducedMotion()

  const [ordersState, setOrdersState] = useState<PlainOrder[]>(orders)
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [filter, setFilter] = useState<'all' | 'today' | 'pending' | 'delivered' | 'cancelled'>('all')
  const [sort, setSort] = useState<'latest' | 'highValue' | 'deliveryStage'>('latest')
  const [currentPage, setCurrentPage] = useState(1)
  const [expandedItems, setExpandedItems] = useState<Set<string>>(() => new Set())
  const [draftStatus, setDraftStatus] = useState<Record<string, OrderStatus>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
  const [partnerPickerOrderId, setPartnerPickerOrderId] = useState<string | null>(null)
  const [partnerCandidates, setPartnerCandidates] = useState<DeliveryPartnerCandidate[]>([])
  const [partnerRadiusKm, setPartnerRadiusKm] = useState<number | null>(null)
  const [partnerLoading, setPartnerLoading] = useState(false)
  const [assigningPartnerId, setAssigningPartnerId] = useState<string | null>(null)

  useEffect(() => setOrdersState(orders), [orders])

  useEffect(() => {
    if (!viewerId) return
    const socket = getSocket()
    const emitIdentity = () => {
      socket.emit('identity', { userId: viewerId, role: viewerRole })
    }

    if (socket.connected) {
      emitIdentity()
    }

    socket.on('connect', emitIdentity)
    return () => {
      socket.off('connect', emitIdentity)
    }
  }, [viewerId, viewerRole])

  const activePartnerOrder =
    partnerPickerOrderId ? ordersState.find((order) => order._id === partnerPickerOrderId) ?? null : null

  const refreshOrders = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/get-orders', { cache: 'no-store' })
      const data = await res.json().catch(() => [])
      if (!res.ok || !Array.isArray(data)) return
      setOrdersState(data as PlainOrder[])
    } catch {
      return
    }
  }, [])

  const stats = useMemo(() => {
    const total = ordersState.length
    const cancelled = ordersState.filter((o) => (o.status ?? 'pending') === 'cancelled').length
    const delivered = ordersState.filter((o) => (o.status ?? 'pending') === 'delivered').length
    const pending = Math.max(0, total - delivered - cancelled)
    return { total, pending, delivered, cancelled }
  }, [ordersState])

  const normalizedQuery = deferredQuery.trim().toLowerCase()

  const filteredOrders = useMemo(() => {
    const now = new Date()
    const isToday = (ms: number) => {
      const d = new Date(ms)
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
    }

    const matchesQuery = (order: PlainOrder) => {
      if (!normalizedQuery) return true
      const haystack = [
        order.orderNumber,
        order._id,
        safeText(order.customer?.name),
        safeText(order.customer?.mobile),
        safeText(order.address?.fullAddress),
        safeText(order.address?.city),
        safeText(order.address?.state),
        safeText(order.address?.pincode),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(normalizedQuery)
    }

    const matchesFilter = (order: PlainOrder) => {
      const status = (order.status ?? 'pending') as OrderStatus
      
      // Hide cancelled unpaid online orders (failed checkout sessions)
      if (status === 'cancelled' && order.paymentMethod === 'online' && !order.isPaid) {
        return false
      }
      
      if (filter === 'all') return true
      if (filter === 'today') return isToday(order.createdAtMs)
      if (filter === 'pending') return status !== 'delivered' && status !== 'cancelled'
      if (filter === 'delivered') return status === 'delivered'
      return status === 'cancelled'
    }

    return ordersState.filter((o) => matchesQuery(o) && matchesFilter(o))
  }, [filter, normalizedQuery, ordersState])

  const sortedOrders = useMemo(() => {
    const list = [...filteredOrders]
    const totalFor = (o: PlainOrder) => {
      if (typeof o.totalAmount === 'number') return o.totalAmount
      return o.items.reduce((sum, item) => sum + parsePrice(item.price) * Math.max(1, item.quantity ?? 1), 0)
    }

    const deliveryRank = (status: OrderStatus) => {
      if (status === 'cancelled') return -3
      if (status === 'delivered') return -2
      return stageIndex(status)
    }

    list.sort((a, b) => {
      if (sort === 'latest') return b.createdAtMs - a.createdAtMs
      if (sort === 'highValue') return totalFor(b) - totalFor(a)
      return deliveryRank((b.status ?? 'pending') as OrderStatus) - deliveryRank((a.status ?? 'pending') as OrderStatus)
    })

    return list
  }, [filteredOrders, sort])

  const totalPages = Math.max(1, Math.ceil(sortedOrders.length / ORDERS_PAGE_SIZE))

  useEffect(() => {
    setCurrentPage(1)
  }, [deferredQuery, filter, sort])

  useEffect(() => {
    setCurrentPage((prev) => Math.min(prev, totalPages))
  }, [totalPages])

  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * ORDERS_PAGE_SIZE
    return sortedOrders.slice(start, start + ORDERS_PAGE_SIZE)
  }, [currentPage, sortedOrders])

  const toggleItems = (orderId: string) => {
    setExpandedItems((prev) => {
      const next = new Set(prev)
      if (next.has(orderId)) next.delete(orderId)
      else next.add(orderId)
      return next
    })
  }

  const setDraftFor = (orderId: string, status: OrderStatus) => {
    setDraftStatus((prev) => ({ ...prev, [orderId]: status }))
  }

  const updateStatus = async (orderId: string, status: OrderStatus) => {
    setSavingId(orderId)
    try {
      const res = await fetch(`/api/admin/update-order-status/${encodeURIComponent(orderId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const message = typeof data?.message === 'string' ? data.message : 'Failed to update order.'
        throw new Error(message)
      }

      const assignmentId =
        typeof data?.assignment === 'string' ? data.assignment : data?.assignment === null ? null : undefined

      setOrdersState((prev) =>
        prev.map((o) =>
          o._id === orderId
            ? {
                ...o,
                status,
                assignmentId: assignmentId ?? o.assignmentId ?? null,
              }
            : o,
        ),
      )
      setDraftStatus((prev) => {
        const next = { ...prev }
        delete next[orderId]
        return next
      })
      const successMessage =
        typeof data?.message === 'string'
          ? data.message
          : status === 'cancelled'
            ? 'Order cancelled.'
            : 'Order status updated.'
      toast.success(successMessage)
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Failed to update order.')
    } finally {
      setSavingId(null)
    }
  }

  const loadPartnerCandidates = useCallback(async (orderId: string, options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false

    try {
      if (!silent) {
        setPartnerLoading(true)
      }

      const res = await fetch(`/api/admin/order-delivery?orderId=${encodeURIComponent(orderId)}`, { cache: 'no-store' })
      const data = (await res.json().catch(() => ({}))) as DeliveryPartnersResponse & { message?: string }
      if (!res.ok) {
        throw new Error(typeof data?.message === 'string' ? data.message : 'Failed to load delivery partners.')
      }

      setPartnerCandidates(Array.isArray(data?.candidates) ? (data.candidates as DeliveryPartnerCandidate[]) : [])
      setPartnerRadiusKm(typeof data?.radiusKm === 'number' ? data.radiusKm : null)

      if (data?.assignedDeliveryBoy && typeof data.assignedDeliveryBoy === 'object') {
        setOrdersState((prev) =>
          prev.map((order) =>
            order._id === orderId ? { ...order, assignedDeliveryBoy: data.assignedDeliveryBoy as PlainOrder['assignedDeliveryBoy'] } : order,
          ),
        )
      }
    } catch (error: unknown) {
      if (!silent) {
        setPartnerCandidates([])
        setPartnerRadiusKm(null)
        toast.error(error instanceof Error ? error.message : 'Failed to load delivery partners.')
      }
    } finally {
      if (!silent) {
        setPartnerLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    const socket = getSocket()
    const handleConnect = () => {
      void refreshOrders()
      if (partnerPickerOrderId) {
        void loadPartnerCandidates(partnerPickerOrderId, { silent: true })
      }
    }
    const handleOrdersRefresh = () => {
      void refreshOrders()
      if (partnerPickerOrderId) {
        void loadPartnerCandidates(partnerPickerOrderId, { silent: true })
      }
    }
    const handleDeliveryPartnerPresenceChanged = (payload?: DeliveryPartnerPresencePayload) => {
      const deliveryBoyId = typeof payload?.deliveryBoyId === 'string' ? payload.deliveryBoyId : ''
      if (!deliveryBoyId || typeof payload?.isOnline !== 'boolean') return

      setOrdersState((prev) =>
        prev.map((order) =>
          order.assignedDeliveryBoy?._id === deliveryBoyId
            ? {
                ...order,
                assignedDeliveryBoy: {
                  ...order.assignedDeliveryBoy,
                  isOnline: payload.isOnline,
                },
              }
            : order,
        ),
      )

      if (partnerPickerOrderId) {
        void loadPartnerCandidates(partnerPickerOrderId, { silent: true })
      }
    }

    socket.on('connect', handleConnect)
    socket.on(REALTIME_EVENTS.adminOrdersRefresh, handleOrdersRefresh)
    socket.on(REALTIME_EVENTS.adminSidebarRefresh, handleOrdersRefresh)
    socket.on(REALTIME_EVENTS.deliveryPartnerPresenceChanged, handleDeliveryPartnerPresenceChanged)
    return () => {
      socket.off('connect', handleConnect)
      socket.off(REALTIME_EVENTS.adminOrdersRefresh, handleOrdersRefresh)
      socket.off(REALTIME_EVENTS.adminSidebarRefresh, handleOrdersRefresh)
      socket.off(REALTIME_EVENTS.deliveryPartnerPresenceChanged, handleDeliveryPartnerPresenceChanged)
    }
  }, [loadPartnerCandidates, partnerPickerOrderId, refreshOrders])

  const openPartnerPicker = async (orderId: string) => {
    setPartnerPickerOrderId(orderId)
    await loadPartnerCandidates(orderId)
  }

  const assignPartner = async (orderId: string, deliveryBoyId: string) => {
    try {
      setAssigningPartnerId(deliveryBoyId)
      const res = await fetch('/api/admin/order-delivery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, deliveryBoyId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data?.message === 'string' ? data.message : 'Failed to assign delivery partner.')
      }

      setOrdersState((prev) =>
        prev.map((order) =>
          order._id === orderId
            ? {
                ...order,
                status: (typeof data?.status === 'string' ? data.status : order.status) as OrderStatus,
                assignmentId:
                  typeof data?.assignmentId === 'string' ? data.assignmentId : order.assignmentId ?? null,
                assignedDeliveryBoy:
                  data?.assignedDeliveryBoy && typeof data.assignedDeliveryBoy === 'object'
                    ? (data.assignedDeliveryBoy as PlainOrder['assignedDeliveryBoy'])
                    : order.assignedDeliveryBoy ?? null,
              }
            : order,
        ),
      )

      toast.success(typeof data?.message === 'string' ? data.message : 'Delivery partner assigned.')
      setPartnerPickerOrderId(null)
      setPartnerCandidates([])
      setPartnerRadiusKm(null)
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Failed to assign delivery partner.')
    } finally {
      setAssigningPartnerId(null)
    }
  }

  const contactCustomer = async (order: PlainOrder) => {
    const phone = safeText(order.customer?.mobile) || safeText(order.address?.mobile)
    if (!phone) {
      toast.error('No phone number found.')
      return
    }
    try {
      await navigator.clipboard.writeText(phone)
      toast.success('Phone number copied.')
    } catch {
      toast.error('Could not copy phone number.')
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
        <header className="max-w-3xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
            FRESHIBY Admin
          </p>
          <h1 className="mt-2 text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] text-[#052614] dark:text-white sm:text-[2.85rem]">
            Manage Orders
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#335044] dark:text-white/60">
            A premium operations console for tracking and updating customer orders.
          </p>
        </header>

        <div className="mt-8 rounded-[1.9rem] border border-white/35 bg-white/55 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-7">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-md">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b8176] dark:text-white/45" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search orders, customers, phone..."
                className="h-11 w-full rounded-2xl border border-white/55 bg-white/60 pl-11 pr-4 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur placeholder:text-[#6b8176] focus:outline-none focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="hidden items-center gap-2 rounded-2xl border border-white/55 bg-white/55 p-1 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:flex">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'today', label: 'Today' },
                    { id: 'pending', label: 'Pending' },
                    { id: 'delivered', label: 'Delivered' },
                    { id: 'cancelled', label: 'Cancelled' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilter(t.id)}
                    className={[
                      'rounded-xl px-3 py-2 text-xs font-semibold transition',
                      filter === t.id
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
                onClick={() => setFilter((prev) => (prev === 'pending' ? 'all' : 'pending'))}
                className="inline-flex h-11 items-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-4 text-xs font-semibold text-[#0c2c1b] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10 sm:hidden"
              >
                <Filter className="h-4 w-4" />
                {filter === 'pending' ? 'Pending' : 'Filter'}
              </motion.button>

              <div className="relative">
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as typeof sort)}
                  className="h-11 rounded-2xl border border-white/55 bg-white/60 px-4 text-xs font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none transition hover:bg-emerald-100/60 focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
                >
                  <option value="latest">Latest orders</option>
                  <option value="highValue">High value</option>
                  <option value="deliveryStage">Delivery stage</option>
                </select>
                <ArrowUpDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b8176] dark:text-white/45" />
              </div>
            </div>
          </div>

          <div className="mt-7 grid gap-3 sm:grid-cols-4">
            {(
              [
                { label: 'Total orders', value: stats.total },
                { label: 'Pending', value: stats.pending },
                { label: 'Delivered', value: stats.delivered },
                { label: 'Cancelled', value: stats.cancelled },
              ] as const
            ).map((metric) => (
              <div
                key={metric.label}
                className="rounded-[1.5rem] border border-white/55 bg-white/60 px-4 py-4 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:hover:bg-emerald-400/10"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
                  {metric.label}
                </p>
                <p className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">
                  {metric.value}
                </p>
              </div>
            ))}
          </div>

          {errorMessage ? (
            <div className="mt-6 rounded-[1.5rem] border border-red-200 bg-red-500/10 p-5 text-sm text-red-800 shadow-sm dark:border-red-400/20 dark:text-red-200 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <p className="leading-7">{errorMessage}</p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-5 py-3 text-sm font-semibold text-white shadow-[0_20px_44px_-26px_rgba(16,185,129,0.65)] transition hover:-translate-y-0.5 hover:shadow-[0_28px_62px_-32px_rgba(16,185,129,0.75)]"
                >
                  <RefreshCcw className="h-4 w-4" />
                  Retry
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {!errorMessage ? (
          <section className="mt-10 space-y-6">
            {sortedOrders.length ? (
              <PaginationControls
                currentPage={currentPage}
                pageSize={ORDERS_PAGE_SIZE}
                totalItems={sortedOrders.length}
                itemLabel="orders"
                onPageChange={setCurrentPage}
              />
            ) : null}

            {paginatedOrders.map((order) => {
              const current = (order.status ?? 'pending') as OrderStatus
              const status = (draftStatus[order._id] ?? current) as OrderStatus
              const needsAssignmentRetry = current === 'out for delivery' && !order.assignmentId
              const hasChange = status !== current || (status === 'out for delivery' && needsAssignmentRetry)
              const locked = current === 'delivered' || current === 'cancelled'

              const payment = paymentBadge({ ...order, status })
              const name = safeText(order.customer?.name) || safeText(order.address?.fullName) || 'Customer'
              const phone = safeText(order.customer?.mobile) || safeText(order.address?.mobile)
              const addressLine =
                safeText(order.address?.fullAddress) ||
                [safeText(order.address?.city), safeText(order.address?.state), safeText(order.address?.pincode)]
                  .filter(Boolean)
                  .join(', ') ||
                'Address unavailable'
              const paymentMethodLabel =
                (order.paymentMethod ?? 'cod') === 'online' ? 'Online Payment' : 'Cash on Delivery'

              const computedTotal = order.items.reduce(
                (sum, item) => sum + parsePrice(item.price) * Math.max(1, item.quantity ?? 1),
                0,
              )
              const total = typeof order.totalAmount === 'number' ? order.totalAmount : computedTotal
              const showItems = expandedItems.has(order._id)
              const assignedPartner = order.assignedDeliveryBoy

              return (
                <motion.article
                  key={order._id}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.5, ease: QZ_EASE }}
                  className="group rounded-[2rem] border border-white/35 bg-white/55 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl transition-all duration-300 hover:-translate-y-0.5 hover:bg-emerald-100/55 dark:border-white/10 dark:bg-white/5 dark:hover:bg-emerald-400/10 sm:p-7"
                >
                  <div className="flex flex-col gap-5 border-b border-black/5 pb-6 dark:border-white/10 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-3">
                        <p className="text-lg font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                          {order.orderNumber}
                        </p>
                        <span
                          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-sm backdrop-blur ${payment.pill}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${payment.dot}`} />
                          {payment.label}
                        </span>
                        <span className="text-[11px] font-semibold text-[#6b8176] dark:text-white/45">
                          {order.createdAtLabel}
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-semibold text-[#335044] dark:text-white/60">
                        <span className="inline-flex items-center gap-2">
                          <User2 className="h-4 w-4 text-emerald-700/70 dark:text-emerald-200/60" />
                          {name}
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <Phone className="h-4 w-4 text-emerald-700/70 dark:text-emerald-200/60" />
                          {phone || '\u2014'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                      <StatusDropdown
                        value={status}
                        onChange={(next) => setDraftFor(order._id, next)}
                        disabled={locked}
                        changed={hasChange}
                      />
                      <button
                        type="button"
                        onClick={() => updateStatus(order._id, status)}
                        disabled={!hasChange || locked || savingId === order._id}
                        className={[
                          'inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold shadow-sm transition sm:w-auto',
                          !hasChange || locked
                            ? 'cursor-not-allowed border border-white/55 bg-white/55 text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white/40'
                            : 'bg-gradient-to-r from-emerald-600 to-green-500 text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] hover:-translate-y-0.5 hover:shadow-[0_28px_58px_-30px_rgba(16,185,129,0.72)]',
                        ].join(' ')}
                      >
                        <ClipboardCheck className="h-4 w-4" />
                        {savingId === order._id ? 'Updating\u2026' : 'Update Status'}
                      </button>
                    </div>
                  </div>

                  <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
                    <div className="space-y-5">
                      <div className="rounded-[1.65rem] border border-white/55 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:p-6">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                          Customer Information
                        </p>
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                          <div className="flex items-start gap-3">
                            <div className="grid h-10 w-10 place-items-center rounded-2xl border border-white/55 bg-white/60 text-emerald-700 shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-emerald-200">
                              <User2 className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#6b8176] dark:text-white/45">Customer</p>
                              <p className="truncate text-sm font-semibold text-[#052614] dark:text-white">{name}</p>
                            </div>
                          </div>

                          <div className="flex items-start gap-3">
                            <div className="grid h-10 w-10 place-items-center rounded-2xl border border-white/55 bg-white/60 text-emerald-700 shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-emerald-200">
                              <Phone className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#6b8176] dark:text-white/45">Phone</p>
                              <p className="truncate text-sm font-semibold text-[#052614] dark:text-white">{phone || '\u2014'}</p>
                            </div>
                          </div>

                          <div className="flex items-start gap-3 sm:col-span-2">
                            <div className="grid h-10 w-10 place-items-center rounded-2xl border border-white/55 bg-white/60 text-emerald-700 shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-emerald-200">
                              <MapPin className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#6b8176] dark:text-white/45">Address</p>
                              <p className="truncate text-sm font-semibold text-[#052614] dark:text-white">{addressLine}</p>
                            </div>
                          </div>

                          <div className="flex items-start gap-3 sm:col-span-2">
                            <div className="grid h-10 w-10 place-items-center rounded-2xl border border-white/55 bg-white/60 text-emerald-700 shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-emerald-200">
                              <CreditCard className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#6b8176] dark:text-white/45">Payment</p>
                              <p className="truncate text-sm font-semibold text-[#052614] dark:text-white">{paymentMethodLabel}</p>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-[1.65rem] border border-white/55 bg-white/60 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                        <button
                          type="button"
                          onClick={() => toggleItems(order._id)}
                          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left sm:px-6"
                        >
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                              Order Items
                            </p>
                            <p className="mt-1 text-sm font-semibold text-[#052614] dark:text-white">
                              View Items ({order.items.length})
                            </p>
                          </div>
                          <ChevronDown
                            className={`h-5 w-5 text-[#6b8176] transition dark:text-white/45 ${showItems ? 'rotate-180' : ''}`}
                          />
                        </button>

                        <AnimatePresence initial={false}>
                          {showItems ? (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: reduceMotion ? 0 : 0.25, ease: QZ_EASE }}
                              className="overflow-hidden border-t border-black/5 dark:border-white/10"
                            >
                              <div className="space-y-3 p-5 sm:p-6">
                                {order.items.map((item, idx) => {
                                  const itemName = safeText(item.name) || 'Grocery item'
                                  const category = safeText(item.category) || 'Groceries'
                                  const quantity = Math.max(1, Math.floor(item.quantity ?? 1))
                                  const unitPrice = parsePrice(item.price)
                                  const lineTotal = unitPrice * quantity
                                  const image = safeText(item.image)

                                  return (
                                    <div
                                      key={`${order._id}-${item.groceryId ?? itemName}-${idx}`}
                                      className="flex items-center justify-between gap-4 rounded-3xl border border-white/55 bg-white/60 p-3 shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:hover:bg-emerald-400/10 sm:p-4"
                                    >
                                      <div className="flex min-w-0 items-center gap-4">
                                        <div className="relative h-14 w-14 overflow-hidden rounded-3xl border border-black/5 bg-white shadow-sm dark:border-white/10 dark:bg-white/5 sm:h-16 sm:w-16">
                                          {image ? (
                                            <Image src={image} alt={itemName} fill sizes="64px" className="object-contain p-2" />
                                          ) : (
                                            <div className="h-full w-full bg-[linear-gradient(135deg,rgba(16,185,129,0.18),rgba(163,230,53,0.12))]" />
                                          )}
                                        </div>
                                        <div className="min-w-0">
                                          <p className="truncate text-sm font-semibold text-[#052614] dark:text-white">{itemName}</p>
                                          <p className="mt-1 truncate text-xs text-[#6b8176] dark:text-white/45">{category}</p>
                                          <p className="mt-1 text-xs font-semibold text-[#335044] dark:text-white/60">Qty {quantity}</p>
                                        </div>
                                      </div>

                                      <div className="text-right">
                                        <p className="text-sm font-extrabold tabular-nums text-[#052614] dark:text-white">
                                          {money(lineTotal)}
                                        </p>
                                        <p className="mt-1 text-[11px] font-semibold text-[#6b8176] dark:text-white/45">
                                          {quantity > 1 ? `${money(unitPrice)} each` : 'Single item'}
                                        </p>
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            </motion.div>
                          ) : null}
                        </AnimatePresence>
                      </div>
                    </div>

                    <div className="space-y-5">
                      <DeliveryProgress status={status} />

                      <div className="rounded-[1.65rem] border border-white/55 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:p-6">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                          Order Summary
                        </p>
                        <p className="mt-3 text-sm font-semibold text-[#052614] dark:text-white">
                          Total: <span className="font-extrabold tabular-nums">{money(total)}</span>
                        </p>
                        <p className="mt-1 text-xs text-[#6b8176] dark:text-white/45">Payment: {paymentMethodLabel}</p>

                        <div className="mt-5 rounded-[1.45rem] border border-white/55 bg-white/55 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                            Assigned Partner
                          </p>
                          {assignedPartner ? (
                            <div className="mt-3 flex items-center gap-3">
                              <div className="relative h-11 w-11 overflow-hidden rounded-2xl border border-white/55 bg-white/70 shadow-sm dark:border-white/10 dark:bg-white/5">
                                {assignedPartner.image ? (
                                  <Image
                                    src={assignedPartner.image}
                                    alt={assignedPartner.name ?? 'Assigned delivery boy'}
                                    fill
                                    sizes="44px"
                                    className="object-cover"
                                  />
                                ) : (
                                  <div className="grid h-full w-full place-items-center text-sm font-extrabold text-emerald-700 dark:text-emerald-200">
                                    {(assignedPartner.name?.[0] ?? 'D').toUpperCase()}
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[#052614] dark:text-white">
                                  {assignedPartner.name ?? 'Delivery Boy'}
                                </p>
                                <p className="mt-1 text-xs text-[#6b8176] dark:text-white/45">
                                  {assignedPartner.mobile ?? 'No phone saved'}
                                </p>
                              </div>
                              <span
                                className={[
                                  'ml-auto inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-sm backdrop-blur',
                                  assignedPartner.isOnline
                                    ? 'border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200'
                                    : 'border-white/55 bg-white/60 text-[#335044] dark:border-white/10 dark:bg-white/5 dark:text-white/70',
                                ].join(' ')}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${assignedPartner.isOnline ? 'bg-emerald-500' : 'bg-white/70'}`} />
                                {assignedPartner.isOnline ? 'Online' : 'Offline'}
                              </span>
                            </div>
                          ) : (
                            <p className="mt-3 text-sm leading-7 text-[#335044] dark:text-white/60">
                              No delivery partner assigned yet. Broadcast the order or assign one manually.
                            </p>
                          )}
                        </div>

                        <div className="mt-5 grid gap-3 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={() => void openPartnerPicker(order._id)}
                            disabled={locked}
                            className={[
                              'inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-semibold shadow-sm transition',
                              locked
                                ? 'cursor-not-allowed border border-white/55 bg-white/55 text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white/40'
                                : 'border border-white/55 bg-white/60 text-[#052614] backdrop-blur hover:-translate-y-0.5 hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10',
                            ].join(' ')}
                          >
                            <UserPlus className="h-4 w-4" />
                            {assignedPartner ? 'Reassign Partner' : 'Assign Partner'}
                          </button>
                          <button
                            type="button"
                            onClick={() => contactCustomer(order)}
                            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-xs font-semibold text-[#052614] shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
                          >
                            <MessageCircle className="h-4 w-4" />
                            Contact
                          </button>
                          <button
                            type="button"
                            onClick={() => updateStatus(order._id, 'cancelled')}
                            disabled={locked || savingId === order._id}
                            className={[
                              'inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-semibold shadow-sm transition',
                              locked
                                ? 'cursor-not-allowed border border-white/55 bg-white/55 text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white/40'
                                : 'border border-red-200 bg-red-500/10 text-red-800 hover:-translate-y-0.5 hover:bg-red-500/15 dark:border-red-400/20 dark:text-red-200',
                            ].join(' ')}
                          >
                            <Ban className="h-4 w-4" />
                            Cancel Order
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setQuery(order.orderNumber)
                              toast.success('Order focused in search.')
                            }}
                            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-xs font-semibold text-[#052614] shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
                          >
                            <Truck className="h-4 w-4" />
                            Track & Triage
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.article>
              )
            })}

            {!sortedOrders.length ? (
              <div className="rounded-[2rem] border border-white/35 bg-white/55 p-10 text-center shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5">
                <p className="text-xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">No orders found</p>
                <p className="mt-3 text-sm leading-7 text-[#335044] dark:text-white/60">
                  Adjust your search, filters, or sort options to find the orders you need.
                </p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('')
                      setFilter('all')
                      setSort('latest')
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_20px_44px_-26px_rgba(16,185,129,0.65)] transition hover:-translate-y-0.5 hover:shadow-[0_28px_62px_-32px_rgba(16,185,129,0.75)]"
                  >
                    Reset view
                    <span aria-hidden>{'\u2192'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-6 py-3 text-sm font-semibold text-[#052614] shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
                  >
                    Refresh
                    <RefreshCcw className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : null}

            {sortedOrders.length > 1 ? (
              <PaginationControls
                currentPage={currentPage}
                pageSize={ORDERS_PAGE_SIZE}
                totalItems={sortedOrders.length}
                itemLabel="orders"
                onPageChange={setCurrentPage}
              />
            ) : null}
          </section>
        ) : null}

        <PartnerPickerModal
          open={Boolean(activePartnerOrder)}
          order={activePartnerOrder}
          candidates={partnerCandidates}
          radiusKm={partnerRadiusKm}
          loading={partnerLoading}
          assigningPartnerId={assigningPartnerId}
          onClose={() => {
            setPartnerPickerOrderId(null)
            setPartnerCandidates([])
            setPartnerRadiusKm(null)
          }}
          onAssign={(partnerId) => {
            if (!activePartnerOrder) return
            void assignPartner(activePartnerOrder._id, partnerId)
          }}
        />

        <footer className="mt-14 flex flex-col items-center gap-2 text-center text-xs text-[#6b8176] dark:text-white/45">
          <p className="inline-flex items-center gap-2">
            <Leaf className="h-4 w-4 text-emerald-600/60 dark:text-emerald-300/50" />
            FRESHIBY Admin \u00B7 premium order operations
          </p>
          <p className="max-w-2xl leading-6">Status updates sync instantly across customer tracking pages.</p>
        </footer>
    </div>
  )
}

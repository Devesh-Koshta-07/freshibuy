'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import {
  Phone,
  CheckCircle2,
  Clipboard,
  Clock3,
  Leaf,
  MapPin,
  Package,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useDispatch } from 'react-redux'

import { REALTIME_EVENTS } from '@/lib/realtimeEvents'
import { getSocket } from '@/lib/socket'
import Nav from '@/components/Nav'
import { addToCart } from '@/redux/cartSlice'
import type { AppDispatch } from '@/redux/store'
import type { IUser } from '@/redux/userSlice'

const DeliveryRatingModal = dynamic(() => import('@/components/DeliveryRatingModal'), { ssr: false })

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
  createdAtLabel: string
  expectedDeliveryLabel: string
  paymentMethod?: 'cod' | 'online'
  isPaid?: boolean
  status?: OrderStatus
  totalAmount?: number
  items: PlainOrderItem[]
  address?: {
    fullAddress?: string
    city?: string
    state?: string
    pincode?: string
  }
  assignedDeliveryBoy?: {
    _id?: string
    name?: string
    mobile?: string
    image?: string
    isOnline?: boolean
  }
  deliveryRating?: {
    score?: number
    review?: string
  }
}

const QZ_EASE: readonly [number, number, number, number] = [0.22, 1, 0.36, 1]

const safeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const toDialNumber = (value: unknown) => {
  if (typeof value !== 'string') return ''
  return value.replace(/[^\d+]/g, '').trim()
}

const parsePrice = (value: unknown) => {
  if (typeof value !== 'string') return 0
  const numeric = Number(value.replace(/[^\d.-]/g, '').trim())
  return Number.isFinite(numeric) ? numeric : 0
}

const money = (amount: number) =>
  `${'\u20B9'}${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.max(0, amount))}`

const sourceLabel = (name: string, category: string) => {
  const normalized = `${name} ${category}`.toLowerCase()
  if (normalized.includes('egg') || category.toLowerCase().includes('dairy')) return 'DairyFresh Co.'
  if (normalized.includes('banana') || normalized.includes('tomato') || normalized.includes('vegetable'))
    return 'Freshiby Farms'
  if (normalized.includes('almond') || normalized.includes('juice') || category.toLowerCase().includes('beverage'))
    return 'Harvest & Co.'
  return 'Freshiby Select'
}

const getStatus = (status: OrderStatus | undefined) => {
  switch (status) {
    case 'delivered':
      return {
        label: 'Delivered',
        index: 4,
        pill: 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200',
        dot: 'bg-emerald-500',
      }
    case 'out for delivery':
      return {
        label: 'Out for Delivery',
        index: 3,
        pill: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
        dot: 'bg-emerald-400',
      }
    case 'packed':
      return {
        label: 'Packed',
        index: 2,
        pill: 'bg-lime-500/12 text-lime-900 dark:text-lime-200',
        dot: 'bg-lime-400',
      }
    case 'preparing':
      return {
        label: 'Preparing',
        index: 1,
        pill: 'bg-amber-500/12 text-amber-800 dark:text-amber-200',
        dot: 'bg-amber-400',
      }
    case 'pending':
    default:
      return {
        label: status === 'cancelled' ? 'Cancelled' : 'Pending',
        index: 0,
        pill:
          status === 'cancelled'
            ? 'bg-red-500/10 text-red-800 dark:text-red-200'
            : 'bg-amber-500/12 text-amber-800 dark:text-amber-200',
        dot: status === 'cancelled' ? 'bg-red-500' : 'bg-amber-400',
      }
  }
}

function PaymentBadge({ method, isPaid }: { method: PlainOrder['paymentMethod']; isPaid: boolean }) {
  const base =
    'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-sm backdrop-blur'

  if (method === 'online') {
    return isPaid ? (
      <span
        className={`${base} border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Paid online
      </span>
    ) : (
      <span
        className={`${base} border-amber-200 bg-amber-500/12 text-amber-800 dark:border-amber-400/20 dark:text-amber-200`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        Payment pending
      </span>
    )
  }

  return (
    <span
      className={`${base} border-white/50 bg-white/55 text-[#335044] dark:border-white/10 dark:bg-white/5 dark:text-white/65`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
      Pay on delivery
    </span>
  )
}

function OrderProgress({ activeIndex, reduceMotion }: { activeIndex: number; reduceMotion: boolean }) {
  const steps = [
    { label: 'Placed', short: 'Placed', Icon: Clipboard },
    { label: 'Preparing', short: 'Prep', Icon: Clipboard },
    { label: 'Packed', short: 'Packed', Icon: Package },
    { label: 'On the way', short: 'OTW', Icon: Truck },
    { label: 'Delivered', short: 'Done', Icon: CheckCircle2 },
  ]

  const progress = Math.min(100, Math.max(0, (activeIndex / (steps.length - 1)) * 100))

  return (
    <div className="space-y-3">
      {/* Progress bar for all screen sizes */}
      <div className="flex items-center justify-between text-[11px] font-semibold text-[#335044] dark:text-white/65">
        <span>{steps[Math.min(activeIndex, steps.length - 1)]?.label ?? 'Preparing'}</span>
        <span>{Math.round(progress)}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
        <motion.div
          initial={reduceMotion ? undefined : { width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: reduceMotion ? 0 : 0.8, ease: QZ_EASE }}
          className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-lime-400"
        />
      </div>

      {/* Step icons row */}
      <div className="flex items-center justify-between gap-1 pt-1">
        {steps.map((step, index) => {
          const done = index <= activeIndex
          const current = index === activeIndex
          return (
            <div key={step.label} className="flex flex-col items-center gap-1.5 min-w-0 flex-1">
              <div className="relative flex items-center justify-center w-full">
                {/* Connector line (before this step) */}
                {index > 0 && (
                  <div className={`absolute right-1/2 top-1/2 h-0.5 w-full -translate-y-1/2 ${
                    index <= activeIndex ? 'bg-emerald-500/60' : 'bg-black/5 dark:bg-white/10'
                  }`} />
                )}
                <div
                  className={[
                    'relative z-10 grid h-8 w-8 place-items-center rounded-xl border shadow-sm backdrop-blur transition-all duration-300',
                    done
                      ? 'border-emerald-300/70 bg-emerald-500/12 text-emerald-900 dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-100'
                      : 'border-white/50 bg-white/55 text-[#335044] dark:border-white/10 dark:bg-white/5 dark:text-white/60',
                    current ? 'ring-2 ring-emerald-300/60 dark:ring-emerald-500/35' : '',
                  ].join(' ')}
                >
                  <step.Icon className="h-3.5 w-3.5" />
                </div>
              </div>
              <p className={`text-center text-[10px] font-semibold leading-tight ${
                done ? 'text-[#072617] dark:text-emerald-50' : 'text-[#6b8176] dark:text-white/45'
              }`}>
                <span className="hidden sm:inline">{step.label}</span>
                <span className="sm:hidden">{step.short}</span>
              </p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function MyOrdersClient({
  user,
  orders,
  errorMessage,
}: {
  user: IUser
  orders: PlainOrder[]
  errorMessage?: string | null
}) {
  const reduceMotion = useReducedMotion()
  const dispatch = useDispatch<AppDispatch>()
  const [filter, setFilter] = useState<'all' | 'active' | 'delivered'>('all')
  const [ordersState, setOrdersState] = useState<PlainOrder[]>(orders)
  const [liveErrorMessage, setLiveErrorMessage] = useState<string | null>(errorMessage ?? null)
  const [ratingOrderId, setRatingOrderId] = useState<string | null>(null)
  const { scrollYProgress } = useScroll()
  const auraA = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [0, -110])
  const auraB = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [0, -70])

  useEffect(() => {
    setOrdersState(orders)
    setLiveErrorMessage(errorMessage ?? null)
  }, [errorMessage, orders])

  useEffect(() => {
    const viewerId = typeof user?._id === 'string' ? user._id : ''
    if (!viewerId) return

    const socket = getSocket()
    const emitIdentity = () => {
      socket.emit('identity', { userId: viewerId, role: user?.role })
    }

    if (socket.connected) {
      emitIdentity()
    }

    socket.on('connect', emitIdentity)
    return () => {
      socket.off('connect', emitIdentity)
    }
  }, [user?._id, user?.role])

  const fetchOrders = useCallback(async () => {
    try {
      const response = await fetch('/api/user/order?all=1', {
        cache: 'no-store',
        credentials: 'include',
      })
      const payload = (await response.json().catch(() => null)) as { orders?: PlainOrder[]; message?: string } | null

      if (!response.ok || !payload || !Array.isArray(payload.orders)) {
        throw new Error(payload?.message?.trim() || 'Failed to refresh orders.')
      }

      setOrdersState(payload.orders)
      setLiveErrorMessage(null)
    } catch (error) {
      setLiveErrorMessage(error instanceof Error ? error.message : 'Failed to refresh orders.')
    }
  }, [])

  useEffect(() => {
    const socket = getSocket()
    const handleOrdersRefresh = () => {
      void fetchOrders()
    }

    socket.on(REALTIME_EVENTS.userOrdersRefresh, handleOrdersRefresh)
    return () => {
      socket.off(REALTIME_EVENTS.userOrdersRefresh, handleOrdersRefresh)
    }
  }, [fetchOrders])

  const stats = useMemo(() => {
    const total = ordersState.length
    const delivered = ordersState.filter((o) => o.status === 'delivered').length
    const cancelled = ordersState.filter((o) => o.status === 'cancelled').length
    return { total, delivered, active: Math.max(0, total - delivered - cancelled) }
  }, [ordersState])

  const filteredOrders = useMemo(() => {
    if (filter === 'all') return ordersState
    if (filter === 'delivered') return ordersState.filter((o) => o.status === 'delivered')
    return ordersState.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled')
  }, [filter, ordersState])

  const emptyState = liveErrorMessage
    ? { title: 'Unable to load orders', description: liveErrorMessage }
    : ordersState.length === 0
      ? {
          title: 'No orders yet',
          description:
            'Once you place an order, this page will show tracking, delivery details, and reorder shortcuts.',
        }
      : filter === 'delivered'
        ? {
            title: 'No delivered orders yet',
            description: 'Completed deliveries will appear here once an order is marked delivered.',
          }
        : {
            title: 'No active orders right now',
            description: 'Orders that are preparing or out for delivery will show here.',
          }

  const reorder = (order: PlainOrder) => {
    const items = Array.isArray(order.items) ? order.items : []
    if (!items.length) {
      toast.error('No items found in this order.')
      return
    }

    for (const item of items) {
      const groceryId = safeText(item.groceryId)
      if (!groceryId) continue
      dispatch(
        addToCart({
          _id: groceryId,
          name: safeText(item.name) || 'Grocery item',
          category: safeText(item.category) || 'Groceries',
          price: safeText(item.price) || '0',
          unit: safeText(item.unit) || 'unit',
          quantity: Math.max(1, Math.floor(item.quantity ?? 1)),
          image: safeText(item.image) || '/vegetables/tomato.png',
        }),
      )
    }
    toast.success('Added items to your cart.')
  }

  const copy = async (text: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(successMessage)
    } catch {
      toast.error('Could not copy.')
    }
  }

  const glass =
    'border border-white/35 bg-white/55 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

  return (
    <div className="relative min-h-[100svh] overflow-hidden bg-[linear-gradient(135deg,rgba(236,253,245,0.96)_0%,rgba(240,253,250,0.96)_45%,rgba(209,250,229,0.94)_100%)] text-[#072617] dark:bg-[linear-gradient(135deg,rgba(7,17,14,1)_0%,rgba(9,28,22,1)_55%,rgba(6,34,26,1)_100%)] dark:text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <motion.div
          style={{ y: auraA }}
          className="absolute -left-32 -top-28 h-[520px] w-[520px] rounded-full bg-emerald-500/15 blur-3xl dark:bg-emerald-400/10"
        />
        <motion.div
          style={{ y: auraB }}
          className="absolute -right-40 top-[-140px] h-[560px] w-[560px] rounded-full bg-lime-400/14 blur-3xl dark:bg-lime-300/8"
        />
        <div className="absolute inset-0 opacity-[0.085] [background-image:radial-gradient(circle_at_1px_1px,rgba(8,25,18,0.42)_1px,transparent_0)] [background-size:20px_20px] dark:opacity-[0.11] dark:[background-image:radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.18)_1px,transparent_0)]" />
        <motion.div
          animate={reduceMotion ? undefined : { y: [0, -16, 0], rotate: [-6, 6, -6] }}
          transition={reduceMotion ? undefined : { duration: 10.5, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute left-[10%] top-[18%] hidden text-emerald-700/20 dark:text-emerald-200/15 sm:block"
        >
          <Leaf className="h-16 w-16" />
        </motion.div>
        <motion.div
          animate={reduceMotion ? undefined : { y: [0, 14, 0], rotate: [6, -6, 6] }}
          transition={reduceMotion ? undefined : { duration: 12.2, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute right-[12%] top-[26%] hidden text-emerald-700/18 dark:text-emerald-200/12 md:block"
        >
          <Sparkles className="h-14 w-14" />
        </motion.div>
      </div>

      <Nav user={user} />

      <main className="relative mx-auto w-[92%] max-w-6xl pb-24 pt-24 sm:pt-28">
        <header className={`flex flex-col gap-6 rounded-[1.85rem] p-6 sm:p-8 ${glass}`}>
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
                FRESHIBY Account
              </p>
              <h1 className="mt-3 text-3xl font-extrabold tracking-[-0.04em] text-[#072617] dark:text-white sm:text-[2.35rem]">
                My Orders
              </h1>
              <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60 sm:text-[0.95rem]">
                Track, manage, and review your grocery orders.
              </p>
            </div>

            <div className="grid w-full grid-cols-3 gap-3 sm:w-auto sm:min-w-[330px]">
              {[
                { label: 'Total', value: stats.total },
                { label: 'Active', value: stats.active },
                { label: 'Delivered', value: stats.delivered },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-white/40 bg-white/60 px-3 py-3 text-center shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
                    {stat.label}
                  </p>
                  <p className="mt-1 text-lg font-extrabold tabular-nums text-[#072617] dark:text-white">{stat.value}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-4 border-t border-black/5 pt-5 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex w-full rounded-2xl border border-white/35 bg-white/55 p-1 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:w-auto">
              {[
                { id: 'all', label: 'All Orders' },
                { id: 'active', label: 'Active' },
                { id: 'delivered', label: 'Delivered' },
              ].map((tab) => {
                const active = filter === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id as typeof filter)}
                    className={[
                      'flex-1 rounded-2xl px-4 py-2 text-xs font-semibold transition-all duration-300',
                      active
                        ? 'bg-[#072617] text-white shadow-[0_18px_40px_-30px_rgba(7,38,23,0.7)] dark:bg-white dark:text-[#072617]'
                        : 'text-[#335044] hover:bg-white/70 dark:text-white/70 dark:hover:bg-white/10',
                    ].join(' ')}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>

            <Link
              href="/dashboard"
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-emerald-200 bg-white/55 px-5 py-2.5 text-xs font-semibold text-emerald-900 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/70 dark:border-white/10 dark:bg-white/5 dark:text-emerald-200 dark:hover:bg-white/10 sm:w-auto"
            >
              Continue shopping
              <span aria-hidden>{'\u2192'}</span>
            </Link>
          </div>
        </header>

        {filteredOrders.length ? (
          <section className="mt-10 space-y-6">
            {filteredOrders.map((order, index) => {
              const status = getStatus(order.status)
              const orderNumber = String(order._id).slice(-8).toUpperCase()
              const isPaid = Boolean(order.isPaid)
              const totalAmount =
                typeof order.totalAmount === 'number'
                  ? order.totalAmount
                  : order.items.reduce(
                      (sum, item) => sum + parsePrice(item.price) * Math.max(1, Math.floor(item.quantity ?? 1)),
                      0,
                    )

              const addressLine = safeText(order.address?.fullAddress)
              const addressMeta = [
                safeText(order.address?.city),
                safeText(order.address?.state),
                safeText(order.address?.pincode),
              ]
                .filter(Boolean)
                .join(', ')

              const subCard =
                'rounded-[1.7rem] border border-white/45 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:p-6'

              return (
                <motion.article
                  key={order._id}
                  initial={reduceMotion ? undefined : { opacity: 0, y: 22, filter: 'blur(14px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  transition={{ duration: 0.7, ease: QZ_EASE, delay: Math.min(index * 0.05, 0.25) }}
                  whileHover={reduceMotion ? undefined : { y: -4 }}
                  className={`relative overflow-hidden rounded-[1.9rem] p-6 shadow-[0_32px_90px_-68px_rgba(7,26,19,0.65)] transition-shadow duration-500 hover:shadow-[0_44px_110px_-78px_rgba(7,26,19,0.75)] sm:p-7 ${glass}`}
                >
                  <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_0%,rgba(16,185,129,0.18),transparent_52%),radial-gradient(circle_at_100%_20%,rgba(163,230,53,0.14),transparent_46%)] opacity-100" />

                  <div className="relative">
                    <div className="flex flex-col gap-5 border-b border-black/5 pb-6 dark:border-white/10 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between lg:justify-start">
                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                            Order
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full border border-white/50 bg-white/60 px-3 py-1 font-mono text-[12px] font-semibold tracking-[0.14em] shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                              {orderNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => void copy(order._id, 'Order ID copied.')}
                              className="inline-flex items-center gap-2 rounded-full border border-white/50 bg-white/55 px-3 py-1 text-[11px] font-semibold text-[#335044] shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/70 dark:border-white/10 dark:bg-white/5 dark:text-white/70 dark:hover:bg-white/10"
                            >
                              <Clipboard className="h-3.5 w-3.5" />
                              Copy
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1 sm:pl-6 sm:pr-6 sm:border-l sm:border-black/5 dark:sm:border-white/10">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                            Order date
                          </p>
                          <p className="text-sm font-semibold text-[#072617] dark:text-white">{order.createdAtLabel}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <PaymentBadge method={order.paymentMethod} isPaid={isPaid} />
                          <span
                            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold shadow-sm ring-1 ring-white/40 backdrop-blur dark:ring-white/10 ${status.pill}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
                            {status.label}
                          </span>
                        </div>
                      </div>

                      {order.assignedDeliveryBoy && order.status !== 'delivered' && order.status !== 'cancelled' ? (
                        <Link
                          href={`/user/track-order/${encodeURIComponent(order._id)}`}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-green-500 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_28px_58px_-30px_rgba(16,185,129,0.72)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[rgba(236,253,245,0.7)] dark:focus-visible:ring-offset-[#0b1110] sm:w-auto"
                        >
                          <Truck className="h-4 w-4" />
                          Track Order
                        </Link>
                      ) : null}
                    </div>

                    <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                          Items
                        </p>
                        <div className="mt-4 space-y-3">
                          {order.items.map((item, itemIndex) => {
                            const name = safeText(item.name) || 'Grocery item'
                            const category = safeText(item.category) || 'Groceries'
                            const quantity = Math.max(1, Math.floor(item.quantity ?? 1))
                            const unit = safeText(item.unit)
                            const unitPrice = parsePrice(item.price)
                            const lineTotal = unitPrice * quantity
                            const image = safeText(item.image)

                            return (
                              <div
                                key={`${order._id}-${item.groceryId ?? name}-${itemIndex}`}
                                className="group flex items-center justify-between gap-4 rounded-3xl border border-white/50 bg-white/60 p-3 shadow-sm backdrop-blur transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/70 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10 sm:p-4"
                              >
                                <div className="flex min-w-0 items-center gap-4">
                                  <div className="relative h-14 w-14 overflow-hidden rounded-3xl border border-black/5 bg-white shadow-sm dark:border-white/10 dark:bg-white/5 sm:h-16 sm:w-16">
                                    {image ? (
                                      <Image
                                        src={image}
                                        alt={name}
                                        fill
                                        sizes="64px"
                                        className="object-contain p-2 transition-transform duration-300 group-hover:scale-[1.03]"
                                      />
                                    ) : (
                                      <div className="h-full w-full bg-[linear-gradient(135deg,rgba(16,185,129,0.18),rgba(163,230,53,0.12))]" />
                                    )}
                                  </div>

                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold tracking-[-0.02em] text-[#072617] dark:text-white">
                                      {name}
                                    </p>
                                    <p className="mt-1 truncate text-xs text-[#6b8176] dark:text-white/45">
                                      {sourceLabel(name, category)} • {category}
                                    </p>
                                    <p className="mt-1 text-xs font-semibold text-[#335044] dark:text-white/60">
                                      Qty {quantity}
                                      {unit ? <span className="text-[#6b8176] dark:text-white/45"> • {unit}</span> : null}
                                    </p>
                                  </div>
                                </div>

                                <div className="text-right">
                                  <p className="text-sm font-extrabold tabular-nums text-[#072617] dark:text-white">
                                    {money(lineTotal)}
                                  </p>
                                  <p className="mt-1 text-[11px] font-semibold text-[#6b8176] dark:text-white/45">
                                    {quantity > 1 ? `${money(unitPrice)} each` : unit ? `per ${unit}` : 'Single item'}
                                  </p>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>

                      <div className="space-y-5">
                        <div className={subCard}>
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                                Delivery status
                              </p>
                              <p className="mt-2 text-base font-semibold text-[#072617] dark:text-white">{status.label}</p>
                            </div>
                            <div className="inline-flex items-center gap-2 rounded-full border border-white/50 bg-white/55 px-3 py-1 text-[11px] font-semibold text-[#335044] shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-white/70">
                              <Clock3 className="h-3.5 w-3.5" />
                              Express slot
                            </div>
                          </div>
                          <div className="mt-5">
                            {order.status === 'cancelled' ? (
                              <div className="rounded-2xl border border-red-200 bg-red-500/10 p-4 text-xs font-semibold text-red-800 dark:border-red-400/20 dark:text-red-200">
                                This order was cancelled.
                              </div>
                            ) : (
                              <OrderProgress activeIndex={status.index} reduceMotion={!!reduceMotion} />
                            )}
                          </div>
                        </div>

                        <div className={subCard}>
                          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                            Delivery info
                          </p>
                          <div className="mt-4 grid gap-4">
                            <div className="flex items-start gap-3">
                              <div className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-500/12 text-emerald-900 ring-1 ring-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-100 dark:ring-emerald-400/20">
                                <Clock3 className="h-5 w-5" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#072617] dark:text-white">Expected delivery</p>
                                <p className="mt-0.5 text-xs text-[#6b8176] dark:text-white/45">
                                  {order.expectedDeliveryLabel}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-start gap-3">
                              <div className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-500/12 text-emerald-900 ring-1 ring-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-100 dark:ring-emerald-400/20">
                                <MapPin className="h-5 w-5" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#072617] dark:text-white">Address</p>
                                <p className="mt-0.5 line-clamp-2 text-xs text-[#6b8176] dark:text-white/45">
                                  {addressLine || '—'}
                                </p>
                                {addressMeta ? (
                                  <p className="mt-1 text-[11px] font-semibold text-[#335044] dark:text-white/60">{addressMeta}</p>
                                ) : null}
                              </div>
                            </div>

                            {order.assignedDeliveryBoy && order.status !== 'delivered' ? (
                              <div className="flex items-start gap-3">
                                <div className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-500/12 text-emerald-900 ring-1 ring-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-100 dark:ring-emerald-400/20">
                                  <Truck className="h-5 w-5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                                    Assigned delivery boy
                                  </p>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-sm font-semibold text-[#072617] dark:text-white">
                                      {safeText(order.assignedDeliveryBoy.name) || 'Delivery partner assigned'}
                                    </p>
                                    {typeof order.assignedDeliveryBoy.isOnline === 'boolean' ? (
                                      <span
                                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                                          order.assignedDeliveryBoy.isOnline
                                            ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
                                            : 'bg-white/50 text-[#335044] dark:bg-white/5 dark:text-white/60'
                                        }`}
                                      >
                                        <span
                                          className={`h-1.5 w-1.5 rounded-full ${
                                            order.assignedDeliveryBoy.isOnline ? 'bg-emerald-500' : 'bg-white/35'
                                          }`}
                                        />
                                        {order.assignedDeliveryBoy.isOnline ? 'Online' : 'Offline'}
                                      </span>
                                    ) : null}
                                  </div>
                                  <p className="mt-1 text-xs text-[#6b8176] dark:text-white/45">
                                    {safeText(order.assignedDeliveryBoy.name) || 'Delivery partner'}
                                    {safeText(order.assignedDeliveryBoy.mobile)
                                      ? ` - ${safeText(order.assignedDeliveryBoy.mobile)}`
                                      : ' - Contact number unavailable'}
                                  </p>
                                  {toDialNumber(order.assignedDeliveryBoy.mobile) ? (
                                    <a
                                      href={`tel:${toDialNumber(order.assignedDeliveryBoy.mobile)}`}
                                      className="mt-3 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-900 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-emerald-500/15 dark:border-emerald-400/20 dark:text-emerald-200 dark:hover:bg-emerald-500/12"
                                    >
                                      <Phone className="h-4 w-4" />
                                      {safeText(order.assignedDeliveryBoy.name)
                                        ? `Call ${safeText(order.assignedDeliveryBoy.name)}`
                                        : 'Call delivery boy'}
                                    </a>
                                  ) : null}
                                </div>
                              </div>
                            ) : null}
                          </div>
                        </div>

                        <div className={subCard}>
                          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                            Total
                          </p>
                          <div className="mt-3 flex items-baseline justify-between gap-3">
                            <p className="text-sm font-semibold text-[#335044] dark:text-white/60">Order total</p>
                            <p className="text-xl font-extrabold tabular-nums tracking-[-0.03em] text-[#072617] dark:text-white">
                              {money(totalAmount)}
                            </p>
                          </div>
                          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#335044] dark:text-white/60">
                            <span className="inline-flex items-center gap-2 rounded-full border border-white/50 bg-white/55 px-3 py-1 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                              <ReceiptText className="h-3.5 w-3.5" />
                              {order.paymentMethod === 'online' ? 'Online payment' : 'Cash on delivery'}
                            </span>
                            {isPaid && order.paymentMethod === 'online' ? (
                              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-500/10 px-3 py-1 text-emerald-800 shadow-sm backdrop-blur dark:border-emerald-400/20 dark:text-emerald-200">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Paid
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 flex flex-col gap-3 border-t border-black/5 pt-6 dark:border-white/10 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                        {(order.status === 'pending' || order.status === 'preparing') ? (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!confirm('Are you sure you want to cancel this order?')) return
                              try {
                                const res = await fetch('/api/user/cancel-order', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  credentials: 'include',
                                  body: JSON.stringify({ orderId: order._id }),
                                })
                                const data = await res.json()
                                if (!res.ok) throw new Error(data.message || 'Failed to cancel')
                                toast.success(data.message || 'Order cancelled')
                                setOrdersState((prev) =>
                                  prev.map((o) => (o._id === order._id ? { ...o, status: 'cancelled' } : o)),
                                )
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Failed to cancel order')
                              }
                            }}
                            className="inline-flex w-full items-center justify-center rounded-full border border-red-200 bg-red-500/10 px-5 py-2.5 text-xs font-semibold text-red-800 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-red-500/15 dark:border-red-400/20 dark:text-red-200 dark:hover:bg-red-500/12 sm:w-auto"
                          >
                            Cancel Order
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => reorder(order)}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-emerald-200 bg-emerald-500/10 px-5 py-2.5 text-xs font-semibold text-emerald-900 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-emerald-500/15 dark:border-emerald-400/20 dark:text-emerald-200 dark:hover:bg-emerald-500/12 sm:w-auto"
                        >
                          <RotateCcw className="h-4 w-4" />
                          Reorder
                        </button>

                        {order.assignedDeliveryBoy && order.status !== 'delivered' && order.status !== 'cancelled' ? (
                          <Link
                            href={`/user/track-order/${order._id}`}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-emerald-200 bg-[#072617] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#0b3420] dark:border-emerald-400/20 dark:bg-white dark:text-[#072617] dark:hover:bg-emerald-50 sm:w-auto"
                          >
                            <Truck className="h-4 w-4" />
                            Track Order
                          </Link>
                        ) : null}

                        {order.status === 'delivered' && order.assignedDeliveryBoy && !order.deliveryRating?.score ? (
                          <button
                            type="button"
                            onClick={() => setRatingOrderId(order._id)}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_18px_40px_-26px_rgba(245,158,11,0.55)] transition hover:-translate-y-0.5 sm:w-auto"
                          >
                            <Star className="h-4 w-4" />
                            Rate Delivery
                          </button>
                        ) : order.status === 'delivered' && order.deliveryRating?.score ? (
                          <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-amber-200 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-800 dark:border-amber-400/20 dark:text-amber-200 sm:w-auto">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`h-3.5 w-3.5 ${s <= (order.deliveryRating?.score ?? 0) ? 'fill-amber-400 text-amber-400' : 'text-amber-200 dark:text-amber-700'}`}
                              />
                            ))}
                            Rated
                          </span>
                        ) : null}

                        <a
                          href={`/api/user/invoice/${order._id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/60 bg-white/55 px-5 py-2.5 text-xs font-semibold text-[#335044] shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/70 dark:border-white/10 dark:bg-white/5 dark:text-white/70 dark:hover:bg-white/10 sm:w-auto"
                        >
                          <ReceiptText className="h-4 w-4" />
                          View Invoice
                        </a>
                      </div>

                      <div className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/55 bg-white/45 px-5 py-2.5 text-xs font-semibold text-[#335044] shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-white/60 sm:w-auto">
                        <ShieldCheck className="h-4 w-4" />
                        Secure checkout • premium glass UI
                      </div>
                    </div>
                  </div>
                </motion.article>
              )
            })}
          </section>
        ) : null}

        {!filteredOrders.length ? (
          <section className="mt-12">
            <div className={`relative overflow-hidden rounded-[2.1rem] p-8 text-center sm:p-12 ${glass}`}>
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(16,185,129,0.22),transparent_55%),radial-gradient(circle_at_85%_35%,rgba(163,230,53,0.18),transparent_60%)]" />
              <div className="relative mx-auto max-w-xl">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-[1.6rem] border border-white/60 bg-white/60 text-emerald-700 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-emerald-200">
                  <Package className="h-7 w-7" />
                </div>
                <h2 className="mt-6 text-2xl font-extrabold tracking-[-0.04em] text-[#072617] dark:text-white">
                  {emptyState.title}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[#335044] dark:text-white/60">{emptyState.description}</p>
                <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
                  {liveErrorMessage ? (
                    <button
                      type="button"
                      onClick={() => void fetchOrders()}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-green-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_20px_44px_-26px_rgba(16,185,129,0.65)] transition hover:-translate-y-0.5 hover:shadow-[0_28px_62px_-32px_rgba(16,185,129,0.75)] sm:w-auto"
                    >
                      Retry
                      <span aria-hidden>{'\u2192'}</span>
                    </button>
                  ) : ordersState.length ? (
                    <button
                      type="button"
                      onClick={() => setFilter('all')}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-green-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_20px_44px_-26px_rgba(16,185,129,0.65)] transition hover:-translate-y-0.5 hover:shadow-[0_28px_62px_-32px_rgba(16,185,129,0.75)] sm:w-auto"
                    >
                      View all orders
                      <span aria-hidden>{'\u2192'}</span>
                    </button>
                  ) : (
                    <Link
                      href="/dashboard"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-green-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_20px_44px_-26px_rgba(16,185,129,0.65)] transition hover:-translate-y-0.5 hover:shadow-[0_28px_62px_-32px_rgba(16,185,129,0.75)] sm:w-auto"
                    >
                      Start shopping
                      <span aria-hidden>{'\u2192'}</span>
                    </Link>
                  )}
                  <Link
                    href="/user/cart"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/55 bg-white/60 px-6 py-3 text-sm font-semibold text-[#072617] shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/70 dark:border-white/10 dark:bg-white/5 dark:text-white sm:w-auto"
                  >
                    <RotateCcw className="h-4 w-4" />
                    View cart
                  </Link>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* Delivery Rating Modal */}
        {ratingOrderId ? (
          <DeliveryRatingModal
            orderId={ratingOrderId}
            deliveryBoyName={
              ordersState.find((o) => o._id === ratingOrderId)?.assignedDeliveryBoy?.name
            }
            onClose={() => setRatingOrderId(null)}
            onRated={(score) => {
              setOrdersState((prev) =>
                prev.map((o) =>
                  o._id === ratingOrderId
                    ? { ...o, deliveryRating: { score } }
                    : o,
                ),
              )
            }}
          />
        ) : null}

        <footer className="mt-14 flex flex-col items-center gap-2 text-center text-xs text-[#6b8176] dark:text-white/45">
          <p className="inline-flex items-center gap-2">
            <Leaf className="h-4 w-4 text-emerald-600/60 dark:text-emerald-300/50" />
            FRESHIBY premium order tracking
          </p>
          <p className="max-w-2xl leading-6">Status changes sync live across your active order pages.</p>
        </footer>
      </main>
    </div>
  )
}

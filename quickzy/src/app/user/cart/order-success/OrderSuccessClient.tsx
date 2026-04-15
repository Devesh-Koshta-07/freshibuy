'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  Apple,
  ArrowRight,
  Banknote,
  CheckCircle2,
  Clipboard,
  ClipboardCheck,
  Clock,
  MapPin,
  Package,
  Truck,
} from 'lucide-react'
import { useDispatch } from 'react-redux'

import { REALTIME_EVENTS } from '@/lib/realtimeEvents'
import { getSocket } from '@/lib/socket'
import Nav from '@/components/Nav'
import { clearCart } from '@/redux/cartSlice'
import type { AppDispatch } from '@/redux/store'
import type { IUser } from '@/redux/userSlice'

type OrderStatus = 'pending' | 'preparing' | 'packed' | 'out for delivery' | 'delivered' | 'cancelled'

type PlainOrder = {
  _id: string
  items?: Array<{
    name?: string
    price?: string
    unit?: string
    quantity?: number
    image?: string
  }>
  totalAmount?: number
  paymentMethod?: 'cod' | 'online'
  isPaid?: boolean
  status?: OrderStatus
  address?: {
    fullName?: string
    mobile?: string
    city?: string
    state?: string
    pincode?: string
    fullAddress?: string
    latitude?: number
    longitude?: number
  }
  assignedDeliveryBoy?: {
    _id?: string
    name?: string
    mobile?: string
  } | null
  createdAt?: string
}

const QZ_EASE: readonly [number, number, number, number] = [0.22, 1, 0.36, 1]

const parsePrice = (value: unknown) => {
  if (typeof value !== 'string') return 0
  const normalized = value.replace(/[^\d.-]/g, '').trim()
  const numeric = Number(normalized)
  return Number.isFinite(numeric) ? numeric : 0
}

const formatINR = (amount: number) =>
  new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amount)

const money = (amount: number) => `${'\u20B9'}${formatINR(Math.max(0, amount))}`

const aggregateOrders = (orders: PlainOrder[]): PlainOrder => {
  const items = orders.flatMap((order) => order.items ?? [])
  const totalAmount = orders.reduce((sum, order) => {
    const amount = typeof order.totalAmount === 'number' ? order.totalAmount : 0
    return sum + (Number.isFinite(amount) ? amount : 0)
  }, 0)

  const statuses = orders.map((o) => o.status).filter(Boolean) as OrderStatus[]
  const status: OrderStatus =
    statuses.includes('cancelled')
      ? 'cancelled'
      : statuses.includes('pending')
        ? 'pending'
        : statuses.includes('preparing')
          ? 'preparing'
          : statuses.includes('packed')
            ? 'packed'
            : statuses.includes('out for delivery')
              ? 'out for delivery'
              : statuses.length && statuses.every((s) => s === 'delivered')
                ? 'delivered'
                : 'pending'

  const base = orders[0]
  return {
    _id: base?._id ?? '',
    items,
    totalAmount,
    paymentMethod: base?.paymentMethod,
    status,
    address: base?.address,
    createdAt: base?.createdAt,
  }
}

function shimmerClass(enabled: boolean) {
  if (!enabled) return ''
  return 'relative overflow-hidden before:absolute before:inset-0 before:-translate-x-full before:bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.45),transparent)] before:animate-[qz-shimmer_1.2s_infinite]'
}

function ConfettiBurst({ reduceMotion }: { reduceMotion: boolean }) {
  const particles = useMemo(() => {
    const colors = ['#FF7A18', '#FF9F2E', '#FFB347', '#34d399', '#60a5fa', '#f472b6']
    return Array.from({ length: 26 }).map((_, index) => {
      const angle = (index / 26) * Math.PI * 2
      const radius = 70 + (index % 6) * 10
      const x = Math.cos(angle) * radius
      const y = Math.sin(angle) * radius * 0.75 - 14
      const rotate = (index * 47) % 360
      return {
        id: index,
        x,
        y,
        rotate,
        size: 6 + (index % 4),
        color: colors[index % colors.length],
        delay: 0.02 * (index % 10),
      }
    })
  }, [])

  if (reduceMotion) return null

  return (
    <div className="pointer-events-none absolute inset-0">
      {particles.map((p) => (
        <motion.span
          key={p.id}
          initial={{ opacity: 0, x: 0, y: 0, rotate: 0, scale: 0.6 }}
          animate={{ opacity: [0, 1, 0], x: p.x, y: p.y, rotate: p.rotate, scale: [0.8, 1, 0.9] }}
          transition={{ duration: 1.25, ease: QZ_EASE, delay: p.delay }}
          className="absolute left-1/2 top-1/2 rounded-sm"
          style={{
            width: `${p.size}px`,
            height: `${p.size * 0.6}px`,
            background: p.color,
            boxShadow: `0 18px 34px -26px ${p.color}`,
          }}
        />
      ))}
    </div>
  )
}

function SuccessMark({ reduceMotion }: { reduceMotion: boolean }) {
  return (
    <div className="relative mx-auto flex h-28 w-28 items-center justify-center sm:h-32 sm:w-32">
      <motion.div
        aria-hidden
        animate={reduceMotion ? undefined : { scale: [0.95, 1.05, 0.95], opacity: [0.5, 0.85, 0.5] }}
        transition={reduceMotion ? undefined : { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_35%_30%,rgba(255,255,255,0.85),rgba(255,183,71,0.55)_38%,rgba(255,122,24,0.20)_70%,transparent_74%)] blur-2xl"
      />

      <motion.div
        initial={reduceMotion ? undefined : { scale: 0.85, opacity: 0, y: 8 }}
        animate={reduceMotion ? undefined : { scale: 1, opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: QZ_EASE }}
        className="relative grid h-full w-full place-items-center overflow-hidden rounded-full border border-white/15 bg-[#0b0f14]/55 shadow-[0_40px_90px_-66px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,122,24,0.16)] backdrop-blur-2xl after:pointer-events-none after:absolute after:inset-0 after:rounded-full after:bg-[radial-gradient(circle_at_20%_15%,rgba(255,122,24,0.35),transparent_60%),radial-gradient(circle_at_80%_85%,rgba(255,179,71,0.18),transparent_62%)] after:opacity-100"
      >
        <motion.svg
          viewBox="0 0 120 120"
          className="h-16 w-16 sm:h-18 sm:w-18"
          initial={reduceMotion ? undefined : { scale: 0.9 }}
          animate={reduceMotion ? undefined : { scale: [0.98, 1.04, 0.98] }}
          transition={reduceMotion ? undefined : { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        >
          <motion.circle
            cx="60"
            cy="60"
            r="48"
            fill="rgba(11,15,20,0.55)"
            stroke="rgba(255,159,46,0.55)"
            strokeWidth="6"
          />
          <motion.path
            d="M40 62.5 L54.5 77 L83 47"
            fill="none"
            stroke="rgba(34,197,94,0.98)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={reduceMotion ? undefined : { pathLength: 0 }}
            animate={reduceMotion ? undefined : { pathLength: 1 }}
            transition={{ duration: 0.7, ease: QZ_EASE, delay: 0.18 }}
          />
        </motion.svg>

        <ConfettiBurst reduceMotion={reduceMotion} />
      </motion.div>
    </div>
  )
}

function Timeline({
  activeIndex,
  reduceMotion,
}: {
  activeIndex: number
  reduceMotion: boolean
}) {
  const steps = [
    { label: 'Pending', Icon: ClipboardCheck },
    { label: 'Preparing', Icon: ClipboardCheck },
    { label: 'Packed', Icon: Package },
    { label: 'Out for Delivery', Icon: Truck },
    { label: 'Delivered', Icon: CheckCircle2 },
  ] as const

  const progress = Math.min(1, Math.max(0, activeIndex / (steps.length - 1)))

  return (
    <div id="qz-timeline" className="mt-10">
      {/* Desktop / Tablet: horizontal */}
      <div className="hidden md:block">
        <div className="relative overflow-hidden rounded-2xl border border-white/12 bg-[#0b0f14]/45 px-6 py-7 shadow-[0_32px_90px_-70px_rgba(0,0,0,0.75),0_0_0_1px_rgba(255,122,24,0.12)] backdrop-blur-xl before:pointer-events-none before:absolute before:inset-0 before:bg-[radial-gradient(circle_at_12%_0%,rgba(255,122,24,0.28),transparent_60%),radial-gradient(circle_at_92%_80%,rgba(255,179,71,0.14),transparent_58%)] before:opacity-100">
          <div className="absolute left-8 right-8 top-[45px] h-1.5 rounded-full bg-white/10" />
          <motion.div
            className="absolute left-8 right-8 top-[45px] h-1.5 origin-left rounded-full bg-gradient-to-r from-[#FF7A18] via-[#FF9F2E] to-[#FFB347] shadow-[0_18px_40px_-26px_rgba(255,122,24,0.9)]"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: progress }}
            transition={{ duration: reduceMotion ? 0 : 1.2, ease: QZ_EASE, delay: 0.15 }}
            style={{ transformOrigin: 'left', scaleX: progress }}
          />

          <div className="relative grid grid-cols-5 gap-4">
            {steps.map((step, index) => {
              const done = index <= activeIndex
              const active = index === activeIndex
              return (
                <div key={step.label} className="flex flex-col items-center gap-3 text-center">
                  <motion.div
                    whileHover={reduceMotion ? undefined : { y: -2 }}
                    className={[
                      'grid h-12 w-12 place-items-center rounded-2xl border shadow-sm transition',
                      done
                        ? 'border-white/15 bg-[#0b0f14]/55 text-[#FFB347] shadow-[0_18px_60px_-44px_rgba(255,122,24,0.55)]'
                        : 'border-white/10 bg-[#0b0f14]/40 text-white/70',
                      active ? 'shadow-[0_26px_70px_-44px_rgba(255,122,24,0.9)] ring-2 ring-[#FFB347]/70' : '',
                    ].join(' ')}
                  >
                    <step.Icon className="h-5 w-5" />
                  </motion.div>
                  <p
                    className={[
                      'text-xs font-semibold tracking-[-0.01em]',
                      done ? 'text-white' : 'text-white/55',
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

      {/* Mobile: vertical */}
      <div className="md:hidden">
        <div className="relative overflow-hidden rounded-2xl border border-white/12 bg-[#0b0f14]/45 p-5 shadow-[0_32px_90px_-70px_rgba(0,0,0,0.75),0_0_0_1px_rgba(255,122,24,0.12)] backdrop-blur-xl before:pointer-events-none before:absolute before:inset-0 before:bg-[radial-gradient(circle_at_12%_0%,rgba(255,122,24,0.28),transparent_60%),radial-gradient(circle_at_92%_80%,rgba(255,179,71,0.14),transparent_58%)] before:opacity-100">
          <div className="space-y-4">
            {steps.map((step, index) => {
              const done = index <= activeIndex
              const active = index === activeIndex
              return (
                <div key={step.label} className="relative flex items-start gap-3">
                  <div className="relative">
                    <div
                      className={[
                        'grid h-11 w-11 place-items-center rounded-2xl border shadow-sm',
                        done
                          ? 'border-white/15 bg-[#0b0f14]/55 text-[#FFB347] shadow-[0_18px_60px_-44px_rgba(255,122,24,0.55)]'
                          : 'border-white/10 bg-[#0b0f14]/40 text-white/70',
                        active ? 'ring-2 ring-[#FFB347]/70' : '',
                      ].join(' ')}
                    >
                      <step.Icon className="h-5 w-5" />
                    </div>
                    {index < steps.length - 1 ? (
                      <div className="absolute left-1/2 top-12 h-6 w-1 -translate-x-1/2 rounded-full bg-white/10" />
                    ) : null}
                  </div>
                  <div className="pt-1">
                    <p className="text-sm font-semibold text-white">{step.label}</p>
                    <p className="mt-1 text-xs text-white/65">
                      {done ? 'In progress' : 'Upcoming'}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function OrderSuccessClient({
  user,
  order,
  orders,
}: {
  user: IUser
  order?: PlainOrder
  orders?: PlainOrder[]
}) {
  const reduceMotion = useReducedMotion()
  const router = useRouter()
  const dispatch = useDispatch<AppDispatch>()
  const searchParams = useSearchParams()
  const orderIdFromUrl = searchParams.get('orderId')
  const groupIdFromUrl = searchParams.get('groupId')
  const [ready, setReady] = useState(false)
  const [ordersData, setOrdersData] = useState<PlainOrder[] | undefined>(orders)
  const [orderData, setOrderData] = useState<PlainOrder | undefined>(orders?.length ? aggregateOrders(orders) : order)
  const [orderLoading, setOrderLoading] = useState(false)
  const [orderError, setOrderError] = useState<string | null>(null)
  const clearedCartRef = useRef(false)

  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 650)
    return () => window.clearTimeout(t)
  }, [])

  useEffect(() => {
    router.prefetch('/dashboard')
  }, [router])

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

  useEffect(() => {
    if (clearedCartRef.current) return
    if (!orderIdFromUrl && !groupIdFromUrl) return
    clearedCartRef.current = true

    try {
      localStorage.removeItem('freshiby_cart_v1')
    } catch {
      // ignore storage errors
    }
    dispatch(clearCart())
  }, [dispatch, groupIdFromUrl, orderIdFromUrl])

  useEffect(() => {
    if (orders?.length) {
      setOrdersData(orders)
      setOrderData(aggregateOrders(orders))
      return
    }
    setOrdersData(undefined)
    setOrderData(order)
  }, [order, orders])

  const fetchOrder = useCallback(
    async (signal?: AbortSignal) => {
      setOrderLoading(true)
      setOrderError(null)
      try {
        const url = groupIdFromUrl
          ? `/api/user/order?groupId=${encodeURIComponent(groupIdFromUrl)}`
          : orderIdFromUrl
            ? `/api/user/order?orderId=${encodeURIComponent(orderIdFromUrl)}`
            : '/api/user/order?latest=1'

        const response = await fetch(url, { cache: 'no-store', credentials: 'include', signal })
        const payload = (await response.json().catch(() => null)) as
          | (PlainOrder & { message?: string })
          | ({ orders?: PlainOrder[]; message?: string } & Record<string, unknown>)
          | { message?: string }
          | null

        if (!response.ok) {
          const message =
            typeof payload === 'object' && payload && 'message' in payload && typeof payload.message === 'string'
              ? payload.message
              : `Failed to load order (${response.status}).`
          throw new Error(message)
        }

        if (!payload || typeof payload !== 'object') {
          throw new Error('Invalid order response.')
        }

        if ('orders' in payload && Array.isArray(payload.orders) && payload.orders.length) {
          setOrdersData(payload.orders)
          setOrderData(aggregateOrders(payload.orders))
        } else {
          setOrdersData(undefined)
          setOrderData(payload as PlainOrder)
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return
        }
        const message = error instanceof Error ? error.message : 'Failed to load order details.'
        setOrderError(message)
      } finally {
        setOrderLoading(false)
      }
    },
    [groupIdFromUrl, orderIdFromUrl],
  )

  useEffect(() => {
    if (orderData?._id || orderLoading || orderError) return
    const controller = new AbortController()
    void fetchOrder(controller.signal)
    return () => controller.abort()
  }, [fetchOrder, orderData?._id, orderLoading, orderError])

  useEffect(() => {
    const socket = getSocket()
    const handleOrdersRefresh = () => {
      void fetchOrder()
    }

    socket.on(REALTIME_EVENTS.userOrdersRefresh, handleOrdersRefresh)
    return () => {
      socket.off(REALTIME_EVENTS.userOrdersRefresh, handleOrdersRefresh)
    }
  }, [fetchOrder])

  const derived = useMemo(() => {
    const items = orderData?.items ?? []
    const subtotal = items.reduce((sum, item) => sum + parsePrice(item.price) * (item.quantity ?? 1), 0)
    const totalAmount = typeof orderData?.totalAmount === 'number' ? orderData.totalAmount : subtotal
    const deliveryFee = Math.max(0, totalAmount - subtotal)
    const discount = 0

    const status: OrderStatus = (orderData?.status as OrderStatus) ?? 'pending'
    const activeIndex =
      status === 'delivered'
        ? 4
        : status === 'out for delivery'
          ? 3
          : status === 'packed'
            ? 2
            : status === 'preparing'
              ? 1
              : 0

    const createdAt = orderData?.createdAt ? new Date(orderData.createdAt) : null
    const eta = createdAt ? new Date(createdAt.getTime() + 45 * 60 * 1000) : null

    const orderNumber = orderData?._id ? String(orderData._id).slice(-8).toUpperCase() : '—'

    return { subtotal, totalAmount, deliveryFee, discount, activeIndex, eta, orderNumber }
  }, [orderData])

  const primaryTrackOrderId = useMemo(() => {
    const candidates = [
      orderIdFromUrl,
      orderData?._id ? String(orderData._id) : '',
      ordersData?.[0]?._id ? String(ordersData[0]._id) : '',
    ]

    return candidates.find((value) => typeof value === 'string' && value.trim())?.trim() ?? ''
  }, [orderData?._id, orderIdFromUrl, ordersData])

  const primaryTrackHref = primaryTrackOrderId
    ? `/user/track-order/${encodeURIComponent(primaryTrackOrderId)}`
    : null

  const addressLine = orderData?.address?.fullAddress?.trim()
  const addressMeta = [orderData?.address?.city, orderData?.address?.state, orderData?.address?.pincode]
    .filter(Boolean)
    .join(', ')

  return (
    <div className="relative min-h-[100svh] overflow-hidden bg-[linear-gradient(135deg,#FF7A18_0%,#FFB347_60%,#fff7ed_100%)] text-[#1b1208] dark:bg-[linear-gradient(135deg,rgba(255,122,24,0.35)_0%,rgba(255,179,71,0.22)_50%,#070a10_100%)] dark:text-white">
      <style jsx global>{`
        @keyframes qz-shimmer {
          0% {
            transform: translateX(-100%);
          }
          100% {
            transform: translateX(100%);
          }
        }
      `}</style>

      {/* Ambient motion blobs */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -left-40 top-[-160px] h-[520px] w-[520px] rounded-full bg-white/40 blur-3xl dark:bg-white/10"
        animate={reduceMotion ? undefined : { x: [0, 40, 0], y: [0, 30, 0] }}
        transition={reduceMotion ? undefined : { duration: 14, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -right-40 top-10 h-[560px] w-[560px] rounded-full bg-white/30 blur-3xl dark:bg-white/10"
        animate={reduceMotion ? undefined : { x: [0, -44, 0], y: [0, 24, 0] }}
        transition={reduceMotion ? undefined : { duration: 16, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Floating grocery icons */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute left-[6%] top-[18%] hidden opacity-[0.16] blur-[0.4px] sm:block"
        animate={reduceMotion ? undefined : { y: [0, -14, 0], rotate: [-6, 3, -6] }}
        transition={reduceMotion ? undefined : { duration: 10.5, repeat: Infinity, ease: 'easeInOut' }}
      >
        <Image src="/vegetables/carrot.png" alt="" width={180} height={180} className="select-none" />
      </motion.div>
      <motion.div
        aria-hidden
        className="pointer-events-none absolute right-[10%] bottom-[10%] hidden opacity-[0.14] blur-[0.6px] md:block"
        animate={reduceMotion ? undefined : { y: [0, 16, 0], rotate: [5, -2, 5] }}
        transition={reduceMotion ? undefined : { duration: 12.5, repeat: Infinity, ease: 'easeInOut' }}
      >
        <Image src="/vegetables/broccoli.png" alt="" width={160} height={160} className="select-none" />
      </motion.div>
      <motion.div
        aria-hidden
        className="pointer-events-none absolute right-[18%] top-[14%] hidden opacity-[0.16] md:block"
        animate={reduceMotion ? undefined : { y: [0, -10, 0], rotate: [-2, 4, -2] }}
        transition={reduceMotion ? undefined : { duration: 11, repeat: Infinity, ease: 'easeInOut' }}
      >
        <Apple className="h-20 w-20 text-white/80 drop-shadow-[0_22px_40px_rgba(255,122,24,0.45)]" />
      </motion.div>

      <Nav user={user} />

      <main className="relative mx-auto w-[92%] max-w-6xl pb-16 pt-24 sm:pt-28">
        <AnimatePresence mode="wait" initial={false}>
          {!ready ? (
            <motion.section
              key="loading"
              initial={{ opacity: 0, y: 10, filter: 'blur(10px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -8, filter: 'blur(10px)' }}
              transition={{ duration: 0.45, ease: QZ_EASE }}
              className="mx-auto max-w-4xl"
            >
              <div
                className={[
                  shimmerClass(true),
                  'relative overflow-hidden rounded-[24px] border border-white/12 bg-[#0b0f14]/55 p-6 shadow-[0_40px_120px_-80px_rgba(0,0,0,0.75),0_0_0_1px_rgba(255,122,24,0.12)] backdrop-blur-2xl sm:p-10',
                ].join(' ')}
              >
                <div className="h-10 w-10 rounded-2xl bg-white/10" />
                <div className="mt-6 h-8 w-2/3 rounded-xl bg-white/10" />
                <div className="mt-3 h-4 w-1/2 rounded-lg bg-white/10" />
                <div className="mt-10 grid gap-4 sm:grid-cols-2">
                  <div className="h-24 rounded-2xl bg-white/10" />
                  <div className="h-24 rounded-2xl bg-white/10" />
                </div>
              </div>
            </motion.section>
          ) : (
            <motion.section
              key="content"
              initial={{ opacity: 0, y: 18, filter: 'blur(12px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ duration: 0.75, ease: QZ_EASE }}
              className="relative"
            >
              <div className="relative overflow-hidden rounded-[26px] border border-white/12 bg-[#0b0f14]/55 shadow-[0_50px_140px_-90px_rgba(0,0,0,0.78),0_0_0_1px_rgba(255,122,24,0.14)] backdrop-blur-2xl">
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 opacity-90"
                  style={{
                    background:
                      'radial-gradient(circle at 12% 8%, rgba(255,122,24,0.38), transparent 55%), radial-gradient(circle at 96% 18%, rgba(255,179,71,0.24), transparent 62%), radial-gradient(circle at 50% 110%, rgba(255,159,46,0.18), transparent 55%)',
                  }}
                />

                <div className="relative grid gap-8 p-6 sm:p-10 lg:grid-cols-12 lg:gap-10">
                  {/* Left: success content */}
                  <div className="lg:col-span-7">
                    <SuccessMark reduceMotion={!!reduceMotion} />

                    <h1 className="mt-8 text-center text-2xl font-extrabold tracking-[-0.04em] text-white sm:text-3xl lg:text-4xl">
                      {orderData?.status === 'delivered'
                        ? 'Order Delivered Successfully! \u{1F389}'
                        : 'Thank You! Your Order is Confirmed'}
                    </h1>
                    <p className="mx-auto mt-3 max-w-xl text-center text-sm leading-7 text-white/70 sm:text-base">
                      {orderData?.status === 'delivered'
                        ? 'Your groceries have been delivered. Thank you for shopping with Freshiby!'
                        : 'Your groceries are being prepared and will arrive shortly.'}
                    </p>

                    {!orderData?._id ? (
                      <div className="mx-auto mt-6 max-w-xl rounded-2xl border border-white/12 bg-[#0b0f14]/45 px-4 py-3 text-center shadow-[0_26px_80px_-64px_rgba(0,0,0,0.7)] backdrop-blur-xl">
                        <p className="text-sm font-semibold text-white">Loading your order details…</p>
                        <p className="mt-1 text-xs text-white/65">
                          {orderError
                            ? orderError
                            : orderLoading
                              ? 'Please wait a moment.'
                              : 'If you just placed the order, wait a few seconds and try again.'}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={() => void fetchOrder()}
                            disabled={orderLoading}
                            className="inline-flex items-center justify-center rounded-full bg-gradient-to-r from-[#FF7A00] via-[#FF9F2E] to-[#FFB347] px-4 py-2 text-xs font-semibold text-white shadow-[0_18px_55px_-42px_rgba(255,122,24,0.85)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-70"
                          >
                            {orderLoading ? 'Loading…' : 'Retry'}
                          </button>
                          <button
                            type="button"
                            onClick={() => window.location.reload()}
                            className="inline-flex items-center justify-center rounded-full border border-white/12 bg-[#0b0f14]/35 px-4 py-2 text-xs font-semibold text-white/80 shadow-sm backdrop-blur transition hover:bg-[#0b0f14]/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB347]/55"
                          >
                            Refresh
                          </button>
                        </div>
                      </div>
                    ) : null}

                    <Timeline activeIndex={derived.activeIndex} reduceMotion={!!reduceMotion} />

                    <motion.div
                      whileHover={reduceMotion ? undefined : { y: -4 }}
                      className="relative mt-10 overflow-hidden rounded-[22px] border border-white/12 bg-[#0b0f14]/45 p-6 shadow-[0_32px_90px_-70px_rgba(0,0,0,0.75),0_0_0_1px_rgba(255,122,24,0.12)] backdrop-blur-xl transition before:pointer-events-none before:absolute before:inset-0 before:bg-[radial-gradient(circle_at_15%_0%,rgba(255,122,24,0.25),transparent_60%),radial-gradient(circle_at_100%_50%,rgba(255,179,71,0.12),transparent_55%)] before:opacity-100"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70">
                            Order info
                          </p>
                          <p className="mt-1 text-sm font-semibold text-white">
                            Keep this handy for support & tracking.
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-[#0b0f14]/35 px-3 py-1 text-[11px] font-semibold text-white/75 backdrop-blur">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#FFB347]" />
                          Premium status
                        </span>
                      </div>

                      <div className="mt-6 grid gap-4 sm:grid-cols-2">
                        <div className="rounded-2xl border border-white/12 bg-[#0b0f14]/40 p-4 shadow-[0_24px_70px_-58px_rgba(0,0,0,0.7)] ring-1 ring-[#FF7A18]/10 backdrop-blur">
                          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/70">
                            <Clock className="h-4 w-4" />
                            ETA
                          </div>
                          <p className="mt-2 text-base font-bold tracking-[-0.02em] text-white">
                            {derived.eta ? derived.eta.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : 'Soon'}
                          </p>
                          <p className="mt-1 text-xs text-white/65">Estimated delivery time</p>
                        </div>

                        <div className="rounded-2xl border border-white/12 bg-[#0b0f14]/40 p-4 shadow-[0_24px_70px_-58px_rgba(0,0,0,0.7)] ring-1 ring-[#FF7A18]/10 backdrop-blur">
                          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/70">
                            <Clipboard className="h-4 w-4" />
                            Order Number
                          </div>
                          <p className="mt-2 text-base font-bold tracking-[-0.02em] text-white">
                            {derived.orderNumber}
                          </p>
                          <p className="mt-1 text-xs text-white/65">Use for quick reference</p>
                        </div>

                        <div className="rounded-2xl border border-white/12 bg-[#0b0f14]/40 p-4 shadow-[0_24px_70px_-58px_rgba(0,0,0,0.7)] ring-1 ring-[#FF7A18]/10 backdrop-blur">
                          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/70">
                            <Banknote className="h-4 w-4" />
                            Payment
                          </div>
                          <p className="mt-2 text-base font-bold tracking-[-0.02em] text-white">
                            {orderData?.paymentMethod
                              ? orderData.paymentMethod === 'online'
                                ? 'Pay Online'
                                : 'Cash on Delivery'
                              : '—'}
                          </p>
                          <p className="mt-1 text-xs text-white/65">Payment method selected</p>
                        </div>

                        <div className="rounded-2xl border border-white/12 bg-[#0b0f14]/40 p-4 shadow-[0_24px_70px_-58px_rgba(0,0,0,0.7)] ring-1 ring-[#FF7A18]/10 backdrop-blur">
                          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/70">
                            <MapPin className="h-4 w-4" />
                            Delivery
                          </div>
                          <p className="mt-2 line-clamp-2 text-sm font-semibold text-white">
                            {addressLine || 'Delivery address'}
                          </p>
                          <p className="mt-1 text-xs text-white/65">{addressMeta || '—'}</p>
                        </div>
                      </div>

                      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                        {orderData?.status !== 'delivered' && orderData?.assignedDeliveryBoy && primaryTrackHref ? (
                          <motion.div
                            whileHover={reduceMotion ? undefined : { y: -3, scale: 1.01 }}
                            whileTap={reduceMotion ? undefined : { scale: 0.99 }}
                            className="w-full sm:w-auto"
                          >
                            <Link
                              href={primaryTrackHref}
                              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#FF7A00] via-[#FF9F2E] to-[#FFB347] px-5 py-3 text-sm font-semibold text-white shadow-[0_22px_60px_-40px_rgba(255,122,24,0.9)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                            >
                              Track Order
                              <ArrowRight className="h-4 w-4" />
                            </Link>
                          </motion.div>
                        ) : null}

                        <Link
                          href="/dashboard"
                          className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/12 bg-[#0b0f14]/35 px-5 py-3 text-sm font-semibold text-white/85 shadow-sm backdrop-blur transition hover:bg-[#0b0f14]/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB347]/55 sm:w-auto"
                        >
                          {orderData?.status === 'delivered' ? 'Back to Shopping' : 'Continue Shopping'}
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </div>
                    </motion.div>
                  </div>

                  {/* Right: order summary panel */}
                  <div className="lg:col-span-5">
                    <motion.aside
                      whileHover={reduceMotion ? undefined : { y: -4 }}
                      className="relative overflow-hidden rounded-[22px] border border-white/12 bg-[#0b0f14]/55 p-6 shadow-[0_40px_110px_-82px_rgba(0,0,0,0.78),0_0_0_1px_rgba(255,122,24,0.14)] backdrop-blur-2xl transition before:pointer-events-none before:absolute before:inset-0 before:bg-[radial-gradient(circle_at_18%_0%,rgba(255,122,24,0.25),transparent_60%),radial-gradient(circle_at_100%_55%,rgba(255,179,71,0.12),transparent_55%)] before:opacity-100"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70">
                            Order Summary
                          </p>
                          <p className="mt-1 text-lg font-extrabold tracking-[-0.03em] text-white">
                            FRESHIBY Receipt
                          </p>
                        </div>
                        <span className="rounded-full border border-white/12 bg-[#0b0f14]/35 px-3 py-1 text-[11px] font-semibold text-white/80 backdrop-blur">
                          {orderData?.paymentMethod ? (orderData.paymentMethod === 'online' ? 'ONLINE' : 'COD') : '—'}
                        </span>
                      </div>

                      <div className="mt-6 space-y-3 text-sm">
                        <div className="flex items-center justify-between gap-3 text-white/70">
                          <span>Subtotal</span>
                          <span className="font-semibold tabular-nums text-white">
                            {money(derived.subtotal)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 text-white/70">
                          <span>Delivery Fee</span>
                          <span className="font-semibold tabular-nums text-white">
                            {money(derived.deliveryFee)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 text-white/70">
                          <span>Discount</span>
                          <span className="font-semibold tabular-nums text-emerald-300">
                            -{money(derived.discount)}
                          </span>
                        </div>
                      </div>

                      <div className="mt-6 rounded-2xl border border-white/12 bg-[#0b0f14]/40 px-4 py-4 shadow-[0_26px_80px_-64px_rgba(0,0,0,0.7),0_0_0_1px_rgba(255,122,24,0.1)] backdrop-blur">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-semibold text-white/90">Total</span>
                          <span className="text-xl font-extrabold tabular-nums tracking-[-0.02em] text-white">
                            {money(derived.totalAmount)}
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-white/65">
                          {orderData?.items?.length ? `${orderData.items.length} item types in this order.` : '—'}
                        </p>
                      </div>

                      <div className="mt-6 rounded-2xl border border-white/12 bg-[#0b0f14]/40 p-4 shadow-[0_24px_70px_-58px_rgba(0,0,0,0.7)] ring-1 ring-[#FF7A18]/10 backdrop-blur">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70">
                          Items
                        </p>
                        {orderData?.items?.length ? (
                          <div className="mt-3 max-h-56 space-y-2 overflow-auto pr-1">
                            {orderData.items.map((item, index) => {
                              const qty = item.quantity ?? 1
                              const lineTotal = parsePrice(item.price) * qty
                              return (
                                <div
                                  key={`${item.name ?? 'item'}-${index}`}
                                  className="flex items-center justify-between gap-3"
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    {item.image ? (
                                      <div className="relative h-10 w-10 overflow-hidden rounded-2xl border border-white/12 bg-white/10 shadow-sm">
                                        <Image src={item.image} alt="" fill className="object-contain p-1.5" />
                                      </div>
                                    ) : (
                                      <div className="h-10 w-10 rounded-2xl border border-white/12 bg-white/5" />
                                    )}
                                    <div className="min-w-0">
                                      <p className="truncate text-sm font-semibold text-white">
                                        {item.name || 'Item'}
                                      </p>
                                      <p className="mt-0.5 text-xs text-white/65">
                                        {qty}
                                        {item.unit ? ` × ${item.unit}` : null}
                                      </p>
                                    </div>
                                  </div>
                                  <span className="text-sm font-semibold tabular-nums text-white">
                                    {money(lineTotal)}
                                  </span>
                                </div>
                              )
                            })}
                          </div>
                        ) : (
                          <p className="mt-2 text-xs text-white/65">—</p>
                        )}
                      </div>

                      {ordersData && ordersData.length > 1 ? (
                        <div className="mt-6 rounded-2xl border border-white/12 bg-[#0b0f14]/40 p-4 shadow-[0_24px_70px_-58px_rgba(0,0,0,0.7)] ring-1 ring-[#FF7A18]/10 backdrop-blur">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70">
                            Split Orders
                          </p>
                          <p className="mt-2 text-sm font-semibold text-white">
                            This checkout created {ordersData.length} store orders.
                          </p>
                          <div className="mt-3 space-y-2">
                            {ordersData.map((o) => {
                              const id = o._id ? String(o._id) : ''
                              const short = id ? id.slice(-8).toUpperCase() : '—'
                              const amount = typeof o.totalAmount === 'number' ? o.totalAmount : 0
                              const status = (o.status as OrderStatus) ?? 'pending'
                              const trackHref = id ? `/user/track-order/${encodeURIComponent(id)}` : ''
                              return (
                                <div key={id || short} className="flex items-center justify-between gap-3 text-sm">
                                  <span className="font-semibold text-white/85">#{short}</span>
                                  <div className="flex items-center gap-3">
                                    <span className="text-xs font-semibold text-white/55">{status}</span>
                                    <span className="font-semibold tabular-nums text-white">{money(amount)}</span>
                                    {trackHref ? (
                                      <Link
                                        href={trackHref}
                                        className="inline-flex items-center rounded-full border border-white/12 bg-white/5 px-3 py-1 text-[11px] font-semibold text-white/85 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB347]/55"
                                      >
                                        Track
                                      </Link>
                                    ) : null}
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      ) : null}

                      <div className="mt-6 space-y-4">
                        <div className="rounded-2xl border border-white/12 bg-[#0b0f14]/40 p-4 shadow-[0_24px_70px_-58px_rgba(0,0,0,0.7)] ring-1 ring-[#FF7A18]/10 backdrop-blur">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70">
                            {groupIdFromUrl ? 'Order Group ID' : 'Order ID'}
                          </p>
                          <p className="mt-2 break-all text-sm font-semibold text-white">
                            {groupIdFromUrl || orderData?._id || '—'}
                          </p>
                        </div>

                        <div className="rounded-2xl border border-white/12 bg-[#0b0f14]/40 p-4 shadow-[0_24px_70px_-58px_rgba(0,0,0,0.7)] ring-1 ring-[#FF7A18]/10 backdrop-blur">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70">
                            Contact Details
                          </p>
                          <p className="mt-2 text-sm font-semibold text-white">
                            {orderData?.address?.fullName?.trim() || user.name}
                          </p>
                          <p className="mt-1 text-xs text-white/65">
                            {orderData?.address?.mobile?.trim() || user.mobile || '—'}
                          </p>
                        </div>

                        <div className="rounded-2xl border border-white/12 bg-[#0b0f14]/40 p-4 shadow-[0_24px_70px_-58px_rgba(0,0,0,0.7)] ring-1 ring-[#FF7A18]/10 backdrop-blur">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70">
                            Delivery Address
                          </p>
                          <p className="mt-2 text-sm font-semibold text-white">
                            {addressLine || '—'}
                          </p>
                          <p className="mt-1 text-xs text-white/65">{addressMeta || '—'}</p>
                        </div>
                      </div>
                    </motion.aside>
                  </div>
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </div>
  )
}

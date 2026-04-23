'use client'

import dynamic from 'next/dynamic'
import { motion, useReducedMotion } from 'framer-motion'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  BadgeIndianRupee,
  CheckCircle2,
  Clipboard,
  Clock3,
  MapPin,
  Navigation,
  Package,
  Phone,
  RefreshCcw,
  ShieldCheck,
  Store,
  Truck,
  User2,
} from 'lucide-react'

import DeliveryChat from '@/components/DeliveryChat'
import type { LiveMapLocation } from '@/components/LiveMap'
import { REALTIME_EVENTS } from '@/lib/realtimeEvents'
import { getSocket, isSocketServerLikelyReachableFromCurrentPage } from '@/lib/socket'

const LiveMap = dynamic(() => import('@/components/LiveMap'), {
  ssr: false,
  loading: () => (
    <div className="h-[440px] animate-pulse rounded-[1.95rem] border border-white/35 bg-white/55 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5" />
  ),
})

type OrderStatus = 'pending' | 'preparing' | 'packed' | 'out for delivery' | 'delivered' | 'cancelled'

type TrackedOrder = {
  _id: string
  orderNumber: string
  status?: OrderStatus
  paymentMethod?: 'cod' | 'online'
  isPaid?: boolean
  totalAmount?: number
  createdAtLabel?: string
  updatedAtLabel?: string
  expectedDeliveryLabel?: string
  itemCount?: number
  storeName?: string
  items: Array<{
    groceryId?: string
    name?: string
    price?: string
    unit?: string
    image?: string
    quantity?: number
  }>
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
    image?: string
    isOnline?: boolean
  } | null
  tracking: {
    customerLocation: LiveMapLocation | null
    deliveryBoyLocation: LiveMapLocation | null
    routePlan: {
      routingMode: 'heuristic' | 'road'
      pathCoordinates: LiveMapLocation[] | null
      stops: Array<{
        assignmentId: string
        fullAddress?: string
        destination: LiveMapLocation | null
        estimatedArrivalAt: string | null
        legDistanceMeters: number | null
      }>
    } | null
  }
}

type DeliveryLocationEventPayload = {
  deliveryBoyId?: string
  orderIds?: string[]
  location?: LiveMapLocation | null
  accuracyMeters?: number | null
  recordedAt?: string | null
}

const MAX_LIVE_LOCATION_ACCURACY_METERS = 350
const ROUTE_REFRESH_MIN_INTERVAL_MS = 3000
const ROUTE_REFRESH_MIN_MOVEMENT_KILOMETERS = 0.008
const ROUTE_REFRESH_DEBOUNCE_MS = 250
const SOCKET_FALLBACK_POLL_INTERVAL_MS = 1500
const TIMELINE_EASE = [0.22, 1, 0.36, 1] as const

const safeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const hasValidLocation = (value: unknown): value is LiveMapLocation => {
  if (!value || typeof value !== 'object') return false
  const candidate = value as { latitude?: unknown; longitude?: unknown }
  return (
    Number.isFinite(candidate.latitude) &&
    Number.isFinite(candidate.longitude) &&
    !(Math.abs(Number(candidate.latitude)) < 0.000001 && Math.abs(Number(candidate.longitude)) < 0.000001)
  )
}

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

const haversineKilometers = (from: LiveMapLocation, to: LiveMapLocation) => {
  const toRad = (value: number) => (value * Math.PI) / 180
  const earthRadiusKm = 6371
  const dLat = toRad(to.latitude - from.latitude)
  const dLon = toRad(to.longitude - from.longitude)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.latitude)) * Math.cos(toRad(to.latitude)) * Math.sin(dLon / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return earthRadiusKm * c
}

const formatDistance = (from: LiveMapLocation | null, to: LiveMapLocation | null) => {
  if (!from || !to) return 'Waiting for live route'
  const kilometers = haversineKilometers(from, to)
  if (!Number.isFinite(kilometers)) return 'Waiting for live route'
  if (kilometers < 1) return `${Math.max(50, Math.round(kilometers * 1000))} m away`
  return `${kilometers.toFixed(kilometers >= 10 ? 0 : 1)} km away`
}

const formatMeters = (distanceMeters?: number | null) => {
  if (typeof distanceMeters !== 'number' || !Number.isFinite(distanceMeters)) return 'Pending'
  if (distanceMeters < 1000) return `${Math.max(50, Math.round(distanceMeters))} m`
  return `${(distanceMeters / 1000).toFixed(distanceMeters >= 10000 ? 0 : 1)} km`
}

const formatEta = (value?: string | null) => {
  if (!value) return 'ETA pending'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'ETA pending'
  return new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).format(date)
}

const getStatusMeta = (status: OrderStatus | undefined) => {
  switch (status) {
    case 'delivered':
      return { label: 'Delivered', index: 3, pill: 'border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200' }
    case 'out for delivery':
      return { label: 'Out for Delivery', index: 2, pill: 'border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200' }
    case 'packed':
      return { label: 'Packed', index: 1, pill: 'border-lime-200 bg-lime-500/10 text-lime-900 dark:border-lime-400/20 dark:text-lime-200' }
    case 'cancelled':
      return { label: 'Cancelled', index: 0, pill: 'border-red-200 bg-red-500/10 text-red-800 dark:border-red-400/20 dark:text-red-200' }
    default:
      return { label: 'Preparing', index: 0, pill: 'border-amber-200 bg-amber-500/10 text-amber-800 dark:border-amber-400/20 dark:text-amber-200' }
  }
}

function InfoCard({
  title,
  value,
  description,
  Icon,
}: {
  title: string
  value: string
  description: string
  Icon: React.ComponentType<{ className?: string }>
}) {
  return (
    <div className="rounded-[1.65rem] border border-white/55 bg-white/60 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="grid h-11 w-11 place-items-center rounded-2xl border border-white/55 bg-white/60 text-emerald-700 shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-emerald-200">
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">{title}</p>
          <p className="mt-2 text-lg font-bold tracking-[-0.02em] text-[#052614] dark:text-white">{value}</p>
          <p className="mt-1 text-sm leading-6 text-[#335044] dark:text-white/60">{description}</p>
        </div>
      </div>
    </div>
  )
}

function LoadingCard() {
  return <div className="h-[680px] animate-pulse rounded-[2rem] border border-white/35 bg-white/55 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5" />
}

function DeliveryProgressTimeline({
  steps,
  activeIndex,
}: {
  steps: Array<{
    label: string
    Icon: React.ComponentType<{ className?: string }>
  }>
  activeIndex: number
}) {
  const reduceMotion = useReducedMotion()
  const clampedActiveIndex = Math.min(Math.max(activeIndex, 0), Math.max(steps.length - 1, 0))

  return (
    <>
      <div className="space-y-3 md:hidden">
        {steps.map((step, index) => {
          const complete = index < clampedActiveIndex
          const current = index === clampedActiveIndex
          const reached = index <= clampedActiveIndex
          const connectorProgress = complete ? 1 : current ? 0.55 : 0

          return (
            <div key={step.label} className="relative pl-16">
              {index < steps.length - 1 ? (
                <div className="pointer-events-none absolute left-[1.34rem] top-[3.45rem] h-[calc(100%-0.45rem)] w-[3px] -translate-x-1/2 rounded-full bg-black/5 dark:bg-white/10">
                  {complete ? <div className="absolute inset-0 rounded-full bg-emerald-500/90" /> : null}
                  {current ? (
                    <motion.div
                      initial={reduceMotion ? undefined : { scaleY: 0, opacity: 0 }}
                      animate={{ scaleY: connectorProgress, opacity: connectorProgress > 0 ? 1 : 0 }}
                      transition={{ duration: reduceMotion ? 0 : 0.8, delay: reduceMotion ? 0 : index * 0.12, ease: TIMELINE_EASE }}
                      style={{ transformOrigin: 'top' }}
                      className="absolute inset-0 rounded-full bg-gradient-to-b from-emerald-300 via-emerald-500 to-lime-400 shadow-[0_0_22px_rgba(16,185,129,0.55)]"
                    />
                  ) : null}
                  {current && connectorProgress > 0 && !reduceMotion ? (
                    <motion.div
                      aria-hidden="true"
                      className="absolute left-1/2 top-0 h-10 w-3 -translate-x-1/2 rounded-full bg-white/70 blur-[6px]"
                      animate={{ y: ['-35%', '180%'], opacity: [0, 0.9, 0] }}
                      transition={{ duration: 1.35, ease: 'linear', repeat: Infinity, repeatDelay: 0.2, delay: index * 0.1 }}
                    />
                  ) : null}
                </div>
              ) : null}

              <div
                className={[
                  'absolute left-0 top-3.5 grid h-11 w-11 place-items-center rounded-2xl border shadow-sm transition-all duration-300',
                  reached
                    ? 'border-emerald-300/70 bg-emerald-500/12 text-emerald-900 shadow-[0_0_24px_rgba(16,185,129,0.22)] dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-100'
                    : 'border-white/55 bg-white/60 text-[#335044] dark:border-white/10 dark:bg-white/5 dark:text-white/60',
                  current ? 'ring-2 ring-emerald-300/60 dark:ring-emerald-500/35' : '',
                ].join(' ')}
              >
                <step.Icon className="h-5 w-5" />
              </div>

              <div
                className={[
                  'rounded-[1.35rem] border px-4 py-3.5 shadow-sm backdrop-blur transition-all duration-300',
                  current
                    ? 'border-emerald-200/80 bg-emerald-500/10 shadow-[0_18px_46px_-32px_rgba(16,185,129,0.45)] dark:border-emerald-400/20 dark:bg-emerald-500/10'
                    : reached
                      ? 'border-emerald-100/70 bg-emerald-500/[0.07] dark:border-emerald-400/10 dark:bg-emerald-500/[0.06]'
                      : 'border-white/55 bg-white/60 dark:border-white/10 dark:bg-white/5',
                ].join(' ')}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#052614] dark:text-white">{step.label}</p>
                    <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">
                      {current ? 'Current stage' : complete ? 'Completed' : 'Upcoming'}
                    </p>
                  </div>
                  <span
                    className={[
                      'inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2 text-[11px] font-bold',
                      reached
                        ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
                        : 'bg-white/55 text-[#6b8176] dark:bg-white/5 dark:text-white/45',
                    ].join(' ')}
                  >
                    {index + 1}
                  </span>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="hidden md:grid md:grid-cols-4 md:gap-4">
        {steps.map((step, index) => {
          const complete = index < clampedActiveIndex
          const current = index === clampedActiveIndex
          const reached = index <= clampedActiveIndex
          const connectorProgress = complete ? 1 : current ? 0.55 : 0

          return (
            <div key={step.label} className="relative min-w-0">
              {index < steps.length - 1 ? (
                <div className="pointer-events-none absolute left-[4.35rem] right-[-1.15rem] top-[2.2rem] z-0">
                  <div className="h-1.5 rounded-full bg-black/5 dark:bg-white/10" />
                  {complete ? <div className="absolute left-0 top-0 h-1.5 w-full rounded-full bg-emerald-500/90" /> : null}
                  {current ? (
                    <motion.div
                      initial={reduceMotion ? undefined : { scaleX: 0, opacity: 0 }}
                      animate={{ scaleX: connectorProgress, opacity: connectorProgress > 0 ? 1 : 0 }}
                      transition={{ duration: reduceMotion ? 0 : 0.8, delay: reduceMotion ? 0 : index * 0.12, ease: TIMELINE_EASE }}
                      style={{ transformOrigin: 'left' }}
                      className="absolute left-0 top-0 h-1.5 w-full rounded-full bg-gradient-to-r from-emerald-300 via-emerald-500 to-lime-400 shadow-[0_0_26px_rgba(16,185,129,0.65)]"
                    />
                  ) : null}
                  {current && connectorProgress > 0 && !reduceMotion ? (
                    <motion.div
                      aria-hidden="true"
                      className="absolute top-1/2 h-3 w-10 -translate-y-1/2 rounded-full bg-white/75 blur-[6px]"
                      animate={{ x: ['-35%', '180%'], opacity: [0, 0.95, 0] }}
                      transition={{ duration: 1.45, ease: 'linear', repeat: Infinity, repeatDelay: 0.2, delay: index * 0.1 }}
                    />
                  ) : null}
                </div>
              ) : null}

              <div
                className={[
                  'relative z-10 min-h-[136px] rounded-[1.4rem] border px-4 py-4 shadow-sm backdrop-blur transition-all duration-300',
                  current
                    ? 'border-emerald-200/80 bg-emerald-500/10 shadow-[0_22px_52px_-34px_rgba(16,185,129,0.45)] dark:border-emerald-400/20 dark:bg-emerald-500/10'
                    : reached
                      ? 'border-emerald-100/70 bg-emerald-500/[0.07] dark:border-emerald-400/10 dark:bg-emerald-500/[0.06]'
                      : 'border-white/55 bg-white/60 dark:border-white/10 dark:bg-white/5',
                ].join(' ')}
              >
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={[
                      'grid h-12 w-12 place-items-center rounded-2xl border shadow-sm transition-all duration-300',
                      reached
                        ? 'border-emerald-300/70 bg-emerald-500/12 text-emerald-900 shadow-[0_0_24px_rgba(16,185,129,0.2)] dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-100'
                        : 'border-white/55 bg-white/60 text-[#335044] dark:border-white/10 dark:bg-white/5 dark:text-white/60',
                      current ? 'ring-2 ring-emerald-300/60 dark:ring-emerald-500/35' : '',
                    ].join(' ')}
                  >
                    <step.Icon className="h-5 w-5" />
                  </div>
                  <span
                    className={[
                      'inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2 text-[11px] font-bold',
                      reached
                        ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
                        : 'bg-white/55 text-[#6b8176] dark:bg-white/5 dark:text-white/45',
                    ].join(' ')}
                  >
                    {index + 1}
                  </span>
                </div>

                <div className="mt-5">
                  <p className="text-base font-semibold tracking-[-0.02em] text-[#052614] dark:text-white">{step.label}</p>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">
                      {current ? 'Current stage' : complete ? 'Completed' : 'Upcoming'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

export default function TrackOrderClient({
  viewerId,
  viewerName,
  viewerImage,
  viewerRole,
}: {
  viewerId: string
  viewerName: string
  viewerImage?: string
  viewerRole?: 'user' | 'deliveryboy' | 'admin' | 'moderator' | 'superadmin'
}) {
  const params = useParams() as { orderId?: string | string[] }
  const orderIdParam = params?.orderId
  const orderId = Array.isArray(orderIdParam) ? orderIdParam[0] ?? '' : orderIdParam ?? ''

  const [order, setOrder] = useState<TrackedOrder | null>(null)
  const [deliveryBoyLocation, setDeliveryBoyLocation] = useState<LiveMapLocation | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const routeRefreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastRouteRefreshAtRef = useRef(0)
  const lastRouteRefreshLocationRef = useRef<LiveMapLocation | null>(null)

  const fetchOrder = useCallback(async (options?: { silent?: boolean; riderLocation?: LiveMapLocation | null }) => {
    if (!orderId) {
      setLoading(false)
      setErrorMessage('Missing order id.')
      return
    }

    const silent = options?.silent ?? false
    const riderLocation = options?.riderLocation ?? null

    try {
      if (!silent) setLoading(true)
      setErrorMessage(null)

      const searchParams = new URLSearchParams()
      if (hasValidLocation(riderLocation)) {
        searchParams.set('riderLatitude', String(riderLocation.latitude))
        searchParams.set('riderLongitude', String(riderLocation.longitude))
      }

      const response = await fetch(
        searchParams.size ? `/api/user/get-order/${orderId}?${searchParams.toString()}` : `/api/user/get-order/${orderId}`,
        { cache: 'no-store', credentials: 'include' },
      )
      const payload = (await response.json().catch(() => null)) as { order?: TrackedOrder; message?: string } | null

      if (!response.ok || !payload?.order) {
        throw new Error(payload?.message?.trim() || 'Failed to load this order.')
      }

      const nextOrder = payload.order

      setOrder((current) => {
        const nextRoutePlan = nextOrder.tracking.routePlan
        const previousPathCoordinates = current?.tracking.routePlan?.pathCoordinates

        if (nextRoutePlan && (!nextRoutePlan.pathCoordinates || nextRoutePlan.pathCoordinates.length < 2) && previousPathCoordinates?.length) {
          return {
            ...nextOrder,
            tracking: {
              ...nextOrder.tracking,
              routePlan: {
                ...nextRoutePlan,
                pathCoordinates: previousPathCoordinates,
              },
            },
          }
        }

        return nextOrder
      })
      setDeliveryBoyLocation(
        hasValidLocation(riderLocation)
          ? riderLocation
          : hasValidLocation(nextOrder.tracking.deliveryBoyLocation)
            ? nextOrder.tracking.deliveryBoyLocation
            : null,
      )
    } catch (error) {
      if (!silent) {
        setOrder(null)
        setDeliveryBoyLocation(null)
        setErrorMessage(error instanceof Error ? error.message : 'Failed to load this order.')
      }
    } finally {
      if (!silent) setLoading(false)
    }
  }, [orderId])

  useEffect(() => {
    void fetchOrder()
  }, [fetchOrder])

  useEffect(() => {
    if (!viewerId) return
    const socket = getSocket()
    const emitIdentity = () => socket.emit('identity', { userId: viewerId, role: viewerRole })
    if (socket.connected) emitIdentity()
    socket.on('connect', emitIdentity)
    return () => {
      socket.off('connect', emitIdentity)
    }
  }, [viewerId, viewerRole])

  useEffect(() => {
    const socket = getSocket()
    const handleRefresh = () => void fetchOrder()
    const handleLocationUpdate = (payload: DeliveryLocationEventPayload) => {
      const nextLocation = hasValidLocation(payload?.location) ? payload.location : null
      if (!nextLocation) return

      const accuracyMeters = Number(payload?.accuracyMeters)
      if (Number.isFinite(accuracyMeters) && accuracyMeters > MAX_LIVE_LOCATION_ACCURACY_METERS) {
        return
      }

      const payloadOrderIds = Array.isArray(payload?.orderIds) ? payload.orderIds.filter((value): value is string => typeof value === 'string') : []
      const matchesOrder = payloadOrderIds.includes(orderId)
      const matchesDeliveryBoy = safeText(payload?.deliveryBoyId) === safeText(order?.assignedDeliveryBoy?._id)
      if (!matchesOrder && !matchesDeliveryBoy) return

      setDeliveryBoyLocation(nextLocation)
      setOrder((current) => (current ? { ...current, tracking: { ...current.tracking, deliveryBoyLocation: nextLocation } } : current))

      const now = Date.now()
      const previousLocation = lastRouteRefreshLocationRef.current
      const movedKilometers = previousLocation ? haversineKilometers(previousLocation, nextLocation) : Number.POSITIVE_INFINITY
      const shouldRefreshRoute =
        now - lastRouteRefreshAtRef.current >= ROUTE_REFRESH_MIN_INTERVAL_MS &&
        (
          movedKilometers >= ROUTE_REFRESH_MIN_MOVEMENT_KILOMETERS ||
          order?.tracking?.routePlan?.routingMode !== 'road' ||
          !(order?.tracking?.routePlan?.pathCoordinates?.length)
        )

      if (!shouldRefreshRoute) return
      if (routeRefreshTimeoutRef.current) clearTimeout(routeRefreshTimeoutRef.current)

      routeRefreshTimeoutRef.current = setTimeout(() => {
        lastRouteRefreshAtRef.current = Date.now()
        lastRouteRefreshLocationRef.current = nextLocation
        void fetchOrder({ silent: true, riderLocation: nextLocation })
      }, ROUTE_REFRESH_DEBOUNCE_MS)
    }

    socket.on('connect', handleRefresh)
    socket.on(REALTIME_EVENTS.userOrdersRefresh, handleRefresh)
    socket.on(REALTIME_EVENTS.deliveryLocationUpdated, handleLocationUpdate)
    return () => {
      socket.off('connect', handleRefresh)
      socket.off(REALTIME_EVENTS.userOrdersRefresh, handleRefresh)
      socket.off(REALTIME_EVENTS.deliveryLocationUpdated, handleLocationUpdate)
      if (routeRefreshTimeoutRef.current) clearTimeout(routeRefreshTimeoutRef.current)
    }
  }, [fetchOrder, order?.assignedDeliveryBoy?._id, order?.tracking?.routePlan?.pathCoordinates?.length, order?.tracking?.routePlan?.routingMode, orderId])

  useEffect(() => {
    if (!orderId || isSocketServerLikelyReachableFromCurrentPage()) return
    if (order?.status === 'delivered' || order?.status === 'cancelled') return

    const interval = window.setInterval(() => {
      void fetchOrder({ silent: true, riderLocation: deliveryBoyLocation })
    }, SOCKET_FALLBACK_POLL_INTERVAL_MS)

    return () => window.clearInterval(interval)
  }, [deliveryBoyLocation, fetchOrder, order?.status, orderId])

  const status = getStatusMeta(order?.status)
  const customerLocation = hasValidLocation(order?.tracking.customerLocation) ? order.tracking.customerLocation : null
  const routePlan = order?.tracking.routePlan ?? null
  const routeStops = routePlan?.stops.map((stop) => stop.destination).filter((stop): stop is LiveMapLocation => Boolean(stop)) ?? []
  const routePath = routePlan?.pathCoordinates ?? null
  const deliveryBoyName = safeText(order?.assignedDeliveryBoy?.name) || 'DeliveryBoy'
  const orderValue = typeof order?.totalAmount === 'number' ? order.totalAmount : (order?.items ?? []).reduce((sum, item) => sum + parsePrice(item.price) * Math.max(1, item.quantity ?? 1), 0)
  const itemCount = typeof order?.itemCount === 'number' ? order.itemCount : (order?.items ?? []).reduce((sum, item) => sum + Math.max(1, item.quantity ?? 1), 0)
  const routeDistance = formatDistance(deliveryBoyLocation, customerLocation)
  const leadStop = routePlan?.stops[0] ?? null
  const addressLine = safeText(order?.address?.fullAddress) || [safeText(order?.address?.city), safeText(order?.address?.state), safeText(order?.address?.pincode)].filter(Boolean).join(', ') || 'Address unavailable'
  const steps = [
    { label: 'Preparing', Icon: Clipboard },
    { label: 'Packed', Icon: Package },
    { label: 'Out for Delivery', Icon: Truck },
    { label: 'Delivered', Icon: CheckCircle2 },
  ]

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.14),transparent_28%),linear-gradient(180deg,#eef8f2_0%,#f6faf8_48%,#edf7f1_100%)] px-4 pb-16 pt-28 dark:bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.18),transparent_20%),linear-gradient(180deg,#07110d_0%,#0b1612_52%,#09110d_100%)] sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between gap-3">
          <Link href="/user/my-order" className="inline-flex items-center gap-2 rounded-full border border-white/55 bg-white/60 px-4 py-2 text-sm font-semibold text-[#335044] shadow-sm backdrop-blur transition hover:-translate-y-0.5 dark:border-white/10 dark:bg-white/5 dark:text-white/70">
            <ArrowLeft className="h-4 w-4" />
            Back to my orders
          </Link>
          <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-sm backdrop-blur ${status.pill}`}>
            <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
            {status.label}
          </span>
        </div>

        {errorMessage ? <div className="mt-6 rounded-[1.5rem] border border-red-200 bg-red-500/10 p-5 text-sm text-red-800 shadow-sm dark:border-red-400/20 dark:text-red-200">{errorMessage}</div> : null}

        <section className="mt-8">
          {loading ? (
            <LoadingCard />
          ) : !order ? (
            <div className="rounded-[2rem] border border-white/35 bg-white/55 p-8 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-10">
              <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white sm:text-4xl">We couldn&apos;t find this order to track.</h1>
            </div>
          ) : (
            <div className="space-y-6">
              <section className="relative overflow-hidden rounded-[2rem] border border-white/35 bg-white/55 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-7">
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.16),transparent_30%),radial-gradient(circle_at_bottom_left,rgba(163,230,53,0.08),transparent_28%)] opacity-90" />
                <div className="relative flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="max-w-3xl">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/80">Freshiby Track Order</p>
                    <h1 className="mt-3 text-4xl font-extrabold leading-[1.02] tracking-[-0.045em] text-[#052614] dark:text-white sm:text-[2.9rem]">{safeText(order.orderNumber) || order._id}</h1>
                    <p className="mt-4 text-sm leading-7 text-[#335044] dark:text-white/60">Track your DeliveryBoy live as the order moves from the current rider location to your saved address.</p>
                  </div>
                  <div className="rounded-[1.55rem] border border-emerald-200 bg-emerald-500/10 px-4 py-4 shadow-sm backdrop-blur dark:border-emerald-400/20">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-emerald-800 dark:text-emerald-200">Live ETA</p>
                    <p className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">{formatEta(leadStop?.estimatedArrivalAt) || safeText(order.expectedDeliveryLabel) || 'Pending'}</p>
                    <p className="mt-1 text-xs font-semibold text-emerald-900/70 dark:text-emerald-100/70">{deliveryBoyLocation ? 'Delivery boy live on map' : order.assignedDeliveryBoy?._id ? 'Waiting for rider location' : 'Assignment pending'}</p>
                  </div>
                </div>
              </section>

              <LiveMap userLocation={customerLocation} deliveryBoyLocation={deliveryBoyLocation} routeStops={routeStops} routePath={routePath ?? undefined} />

              {order.assignedDeliveryBoy?._id ? (
                <DeliveryChat
                  orderId={order._id}
                  viewerId={viewerId}
                  viewerName={viewerName}
                  viewerImage={viewerImage}
                  viewerRole={viewerRole}
                  customerName={deliveryBoyName}
                  customerMobile={safeText(order.assignedDeliveryBoy?.mobile)}
                />
              ) : null}

              <section className="grid gap-4 lg:grid-cols-2">
                <InfoCard title="DeliveryBoy" value={deliveryBoyName} description={safeText(order.assignedDeliveryBoy?.mobile) || (order.assignedDeliveryBoy?._id ? 'Contact number unavailable' : 'Assignment pending')} Icon={User2} />
                <InfoCard title="Delivery Address" value={addressLine} description="Destination locked from your order" Icon={MapPin} />
                <InfoCard title="Store" value={safeText(order.storeName) || 'Freshiby Store'} description={`${Math.max(1, itemCount)} item${itemCount === 1 ? '' : 's'} in this order`} Icon={Store} />
                <InfoCard title="Order Value" value={money(orderValue)} description={order.paymentMethod === 'online' ? (order.isPaid ? 'Paid online' : 'Online payment pending') : 'Cash on delivery'} Icon={BadgeIndianRupee} />
              </section>

              <section className="grid gap-4 lg:grid-cols-3">
                <InfoCard title="Live Distance" value={routeDistance} description="Distance from the rider to your pinned address" Icon={Navigation} />
                <InfoCard title="Expected Delivery" value={safeText(order.expectedDeliveryLabel) || 'Pending'} description={`Leg ${formatMeters(leadStop?.legDistanceMeters)}`} Icon={Clock3} />
                <InfoCard title="Status Updated" value={safeText(order.updatedAtLabel) || 'Pending'} description="Latest status refresh" Icon={Truck} />
              </section>

              <section className="relative overflow-hidden rounded-[1.85rem] border border-white/35 bg-white/55 p-5 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-6">
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(16,185,129,0.1),transparent_28%),radial-gradient(circle_at_bottom_right,rgba(163,230,53,0.08),transparent_26%)] opacity-90" />
                <div className="relative flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">Delivery Progress</p>
                    <p className="mt-2 text-sm leading-6 text-[#335044] dark:text-white/60">Compact stage boxes stay connected, and the glowing trail marks how far your order has moved.</p>
                  </div>
                  <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-200 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-800 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
                    {status.label}
                  </span>
                </div>
                <div className="relative mt-6">
                  <DeliveryProgressTimeline steps={steps} activeIndex={status.index} />
                </div>
              </section>

              <section className="grid gap-4 xl:grid-cols-[1.2fr,0.8fr]">
                <div className="rounded-[1.85rem] border border-white/35 bg-white/55 p-5 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-6">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">Order Items</p>
                  <div className="mt-5 space-y-3">
                    {(order.items ?? []).map((item, index) => {
                      const quantity = Math.max(1, item.quantity ?? 1)
                      const lineTotal = parsePrice(item.price) * quantity
                      return (
                        <div key={`${safeText(item.name)}-${index}`} className="flex items-center justify-between gap-4 rounded-[1.45rem] border border-white/55 bg-white/60 px-4 py-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#052614] dark:text-white">{safeText(item.name) || 'Grocery item'}</p>
                            <p className="mt-1 text-xs text-[#6b8176] dark:text-white/45">Qty {quantity}{safeText(item.unit) ? ` • ${safeText(item.unit)}` : ''}</p>
                          </div>
                          <p className="text-sm font-extrabold text-[#052614] dark:text-white">{money(lineTotal || parsePrice(item.price))}</p>
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="rounded-[1.85rem] border border-white/35 bg-white/55 p-5 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-6">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">Delivery Support</p>
                    <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">This page refreshes automatically when the order status changes, and the rider marker moves live as new socket updates arrive.</p>
                    <div className="mt-5 flex flex-col gap-3">
                      {toDialNumber(order.assignedDeliveryBoy?.mobile) ? (
                        <a href={`tel:${toDialNumber(order.assignedDeliveryBoy?.mobile)}`} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-5 py-3 text-sm font-semibold text-white shadow-[0_20px_44px_-26px_rgba(16,185,129,0.65)] transition hover:-translate-y-0.5 hover:shadow-[0_28px_62px_-32px_rgba(16,185,129,0.75)]">
                          <Phone className="h-4 w-4" />
                          Call {deliveryBoyName}
                        </a>
                      ) : null}
                      <button type="button" onClick={() => void fetchOrder()} className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#335044] shadow-sm backdrop-blur transition hover:-translate-y-0.5 dark:border-white/10 dark:bg-white/5 dark:text-white/70">
                        <RefreshCcw className="h-4 w-4" />
                        Refresh tracking
                      </button>
                    </div>
                  </div>

                  <div className="rounded-[1.65rem] border border-white/35 bg-white/55 p-5 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5">
                    <div className="flex items-start gap-3">
                      <div className="grid h-10 w-10 place-items-center rounded-2xl border border-white/55 bg-white/60 text-[#052614] shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-white">
                        <ShieldCheck className="h-4 w-4" />
                      </div>
                      <p className="text-sm leading-7 text-[#335044] dark:text-white/60">You can reopen this page any time from My Orders to keep watching the rider location in real time.</p>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}

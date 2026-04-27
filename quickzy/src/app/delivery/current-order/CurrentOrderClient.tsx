'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  BadgeIndianRupee,
  CheckCircle2,
  MapPin,
  Navigation,
  Package2,
  Phone,
  RefreshCcw,
  Route,
  Store,
  User2,
  XCircle,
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

type DeliveryAssignmentItem = {
  _id: string
  status: 'broadcasted' | 'assigned' | 'completed'
  createdAt?: string
  order?: {
    _id: string
    totalAmount?: number
    items?: Array<{ quantity?: number }>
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
    user?: {
      name?: string
      mobile?: string
    }
    store?: {
      name?: string
      storeProfile?: {
        name?: string
      }
    }
  }
}

type DeliveryRouteStop = {
  assignmentId: string
  orderId?: string
  orderNumber?: string
  customerName?: string
  mobile?: string
  fullAddress?: string
  storeName?: string
  itemCount?: number
  totalAmount?: number
  sequence: number
  hasCoordinates: boolean
  destination: LiveMapLocation | null
  legDistanceMeters: number | null
  legDurationMinutes: number | null
  cumulativeDistanceMeters: number | null
  cumulativeDurationMinutes: number | null
  estimatedArrivalAt: string | null
  targetArrivalAt: string | null
  latenessMinutes: number
  isLate: boolean
}

type DeliveryRoutePlan = {
  stopCount: number
  totalDistanceMeters: number
  totalDurationMinutes: number
  totalLatenessMinutes: number
  delayedStopCount: number
  nextStopAssignmentId: string | null
  routingProvider: 'heuristic' | 'osrm' | 'mapbox' | 'google'
  routingMode: 'heuristic' | 'road'
  usesTrafficData: boolean
  pathCoordinates: LiveMapLocation[] | null
  stops: DeliveryRouteStop[]
}

const QZ_EASE: readonly [number, number, number, number] = [0.22, 1, 0.36, 1]
const MAX_LIVE_LOCATION_ACCURACY_METERS = 350
const ROUTE_REFRESH_MIN_INTERVAL_MS = 3000
const ROUTE_REFRESH_MIN_MOVEMENT_KILOMETERS = 0.008
const ROUTE_REFRESH_DEBOUNCE_MS = 250
const ASSIGNMENT_FALLBACK_POLL_INTERVAL_MS = 2000

const safeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const orderNumberFromId = (id: string) => {
  const tail = id.slice(-6)
  const numeric = Number.parseInt(tail, 16)
  const stable = Number.isFinite(numeric) ? numeric % 100000 : 0
  return `#QZ${String(stable).padStart(5, '0')}`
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

  return new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}

const getLocationErrorMessage = (error: GeolocationPositionError) => {
  if (error.code === error.PERMISSION_DENIED) {
    return 'Location access is blocked. Enable it in browser settings to keep route tracking visible.'
  }

  if (process.env.NODE_ENV !== 'production') {
    console.warn('[delivery-current-order] geolocation watch warning', {
      code: error.code,
      message: error.message,
    })
  }

  return null
}

const getCurrentBrowserLocation = async () => {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return null
  }

  return new Promise<LiveMapLocation | null>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const accuracyMeters = Number(position.coords.accuracy)
        if (Number.isFinite(accuracyMeters) && accuracyMeters > MAX_LIVE_LOCATION_ACCURACY_METERS) {
          resolve(null)
          return
        }

        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        })
      },
      () => resolve(null),
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 4000,
      },
    )
  })
}

function LoadingCard() {
  return (
    <div className="rounded-[2rem] border border-white/35 bg-white/55 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-7">
      <div className="animate-pulse space-y-4">
        <div className="h-3 w-24 rounded-full bg-black/5 dark:bg-white/10" />
        <div className="h-10 w-52 rounded-full bg-black/5 dark:bg-white/10" />
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-28 rounded-[1.65rem] bg-black/5 dark:bg-white/10" />
          <div className="h-28 rounded-[1.65rem] bg-black/5 dark:bg-white/10" />
        </div>
        <div className="h-[440px] rounded-[1.85rem] bg-black/5 dark:bg-white/10" />
      </div>
    </div>
  )
}

function DetailTile({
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
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
            {title}
          </p>
          <p className="mt-2 text-lg font-bold tracking-[-0.02em] text-[#052614] dark:text-white">{value}</p>
          <p className="mt-1 text-sm leading-6 text-[#335044] dark:text-white/60">{description}</p>
        </div>
      </div>
    </div>
  )
}

type CurrentOrderClientProps = {
  viewer: {
    id: string
    name: string
    image?: string
  }
}

export default function CurrentOrderClient({ viewer }: CurrentOrderClientProps) {
  const reduceMotion = useReducedMotion()
  const [assignment, setAssignment] = useState<DeliveryAssignmentItem | null>(null)
  const [assignments, setAssignments] = useState<DeliveryAssignmentItem[]>([])
  const [routePlan, setRoutePlan] = useState<DeliveryRoutePlan | null>(null)
  const [maxActiveAssignments, setMaxActiveAssignments] = useState(1)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [deliveryBoyLocation, setDeliveryBoyLocation] = useState<LiveMapLocation | null>(null)
  const [locationError, setLocationError] = useState<string | null>(null)
  const routeRefreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastRouteRefreshAtRef = useRef(0)
  const lastRouteRefreshLocationRef = useRef<LiveMapLocation | null>(null)
  const latestBrowserLocationRef = useRef<LiveMapLocation | null>(null)
  const router = useRouter()
  
  // OTP verification states
  const [otpSent, setOtpSent] = useState(false)
  const [otpVerified, setOtpVerified] = useState(false)
  const [otpInput, setOtpInput] = useState('')
  const [otpError, setOtpError] = useState('')
  const [otpSuccess, setOtpSuccess] = useState(false)
  const [otpSubmitting, setOtpSubmitting] = useState(false)

  // Cancel order with OTP states
  const [cancelOtpSent, setCancelOtpSent] = useState(false)
  const [cancelOtpInput, setCancelOtpInput] = useState('')
  const [cancelError, setCancelError] = useState('')
  const [cancelSubmitting, setCancelSubmitting] = useState(false)
  const [showCancelModal, setShowCancelModal] = useState(false)
  
  // Redirect to dashboard when OTP verification is successful
  useEffect(() => {
    if (otpSuccess) {
      const timer = setTimeout(() => {
        router.push('/dashboard')
      }, 5600)
      
      return () => clearTimeout(timer)
    }
  }, [otpSuccess, router])

  const fetchCurrentAssignment = useCallback(async (options?: { silent?: boolean; riderLocation?: LiveMapLocation | null }) => {
    const silent = options?.silent ?? false
    const riderLocation =
      options?.riderLocation ??
      latestBrowserLocationRef.current ??
      (silent ? null : await getCurrentBrowserLocation())

    try {
      if (!silent) {
        setLoading(true)
      }
      setErrorMessage(null)

      const searchParams = new URLSearchParams()
      if (
        riderLocation &&
        Number.isFinite(riderLocation.latitude) &&
        Number.isFinite(riderLocation.longitude)
      ) {
        searchParams.set('riderLatitude', String(riderLocation.latitude))
        searchParams.set('riderLongitude', String(riderLocation.longitude))
      }

      const requestUrl = searchParams.size
        ? `/api/delivery/current-order?${searchParams.toString()}`
        : '/api/delivery/current-order'

      const res = await fetch(requestUrl, { cache: 'no-store' })
      const data = (await res.json().catch(() => ({}))) as {
        active?: boolean
        assignment?: DeliveryAssignmentItem
        assignments?: DeliveryAssignmentItem[]
        routePlan?: DeliveryRoutePlan | null
        maxActiveAssignments?: number
        message?: string
      }

      if (!res.ok) {
        throw new Error(typeof data?.message === 'string' ? data.message : 'Failed to load current delivery.')
      }

      setMaxActiveAssignments(
        typeof data?.maxActiveAssignments === 'number' && Number.isFinite(data.maxActiveAssignments)
          ? Math.max(1, Math.round(data.maxActiveAssignments))
          : 1,
      )

      if (data?.active && data.assignment && typeof data.assignment === 'object') {
        setAssignment(data.assignment)
        setAssignments(Array.isArray(data.assignments) ? data.assignments : [data.assignment])
        setRoutePlan((current) => {
          const nextRoutePlan = data.routePlan && typeof data.routePlan === 'object' ? data.routePlan : null
          const previousPathCoordinates = current?.pathCoordinates

          if (nextRoutePlan && (!nextRoutePlan.pathCoordinates || nextRoutePlan.pathCoordinates.length < 2) && previousPathCoordinates?.length) {
            return {
              ...nextRoutePlan,
              pathCoordinates: previousPathCoordinates,
            }
          }

          return nextRoutePlan
        })
        if (riderLocation) {
          latestBrowserLocationRef.current = riderLocation
          setDeliveryBoyLocation(riderLocation)
        }
        return
      }

      setAssignment(null)
      setAssignments([])
      setRoutePlan(null)
    } catch (error: unknown) {
      if (!silent) {
        setAssignment(null)
        setAssignments([])
        setRoutePlan(null)
        setErrorMessage(error instanceof Error ? error.message : 'Failed to load current delivery.')
      }
    } finally {
      if (!silent) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void fetchCurrentAssignment()
  }, [fetchCurrentAssignment])

  useEffect(() => {
    const socket = getSocket()
    const handleRefresh = () => {
      void fetchCurrentAssignment()
    }

    socket.on(REALTIME_EVENTS.deliveryAssignmentsRefresh, handleRefresh)
    socket.on('connect', handleRefresh)

    return () => {
      socket.off(REALTIME_EVENTS.deliveryAssignmentsRefresh, handleRefresh)
      socket.off('connect', handleRefresh)
    }
  }, [fetchCurrentAssignment])

  useEffect(() => {
    if (isSocketServerLikelyReachableFromCurrentPage()) return

    const interval = window.setInterval(() => {
      void fetchCurrentAssignment({ silent: true, riderLocation: latestBrowserLocationRef.current })
    }, ASSIGNMENT_FALLBACK_POLL_INTERVAL_MS)

    return () => window.clearInterval(interval)
  }, [fetchCurrentAssignment])

  useEffect(() => {
    const activeRouteKey = routePlan?.nextStopAssignmentId ?? assignment?._id
    if (!activeRouteKey) {
      setDeliveryBoyLocation(null)
      setLocationError(null)
      if (routeRefreshTimeoutRef.current) {
        clearTimeout(routeRefreshTimeoutRef.current)
        routeRefreshTimeoutRef.current = null
      }
      return
    }

    if (!navigator.geolocation) {
      setLocationError('Live location is not available in this browser.')
      return
    }

    const watcher = navigator.geolocation.watchPosition(
      (position) => {
        const accuracyMeters = Number(position.coords.accuracy)
        if (Number.isFinite(accuracyMeters) && accuracyMeters > MAX_LIVE_LOCATION_ACCURACY_METERS) {
          return
        }

        const nextLocation = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }
        latestBrowserLocationRef.current = nextLocation
        setDeliveryBoyLocation(nextLocation)
        setLocationError(null)

        const now = Date.now()
        const previousLocation = lastRouteRefreshLocationRef.current
        const movedKilometers =
          previousLocation && nextLocation
            ? haversineKilometers(previousLocation, nextLocation)
            : Number.POSITIVE_INFINITY
        const shouldRefreshRoute =
          now - lastRouteRefreshAtRef.current >= ROUTE_REFRESH_MIN_INTERVAL_MS &&
          (
            movedKilometers >= ROUTE_REFRESH_MIN_MOVEMENT_KILOMETERS ||
            routePlan?.routingMode !== 'road' ||
            !(routePlan?.pathCoordinates?.length)
          )

        if (!shouldRefreshRoute) {
          return
        }

        if (routeRefreshTimeoutRef.current) {
          clearTimeout(routeRefreshTimeoutRef.current)
        }

        routeRefreshTimeoutRef.current = setTimeout(() => {
          lastRouteRefreshAtRef.current = Date.now()
          lastRouteRefreshLocationRef.current = nextLocation
          void fetchCurrentAssignment({ silent: true, riderLocation: nextLocation })
        }, ROUTE_REFRESH_DEBOUNCE_MS)
      },
      (error) => {
        setLocationError(getLocationErrorMessage(error))
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
      },
    )

    return () => {
      navigator.geolocation.clearWatch(watcher)
      if (routeRefreshTimeoutRef.current) {
        clearTimeout(routeRefreshTimeoutRef.current)
        routeRefreshTimeoutRef.current = null
      }
    }
  }, [assignment?._id, fetchCurrentAssignment, routePlan?.nextStopAssignmentId, routePlan?.pathCoordinates?.length, routePlan?.routingMode])

   const handleSendOtp = async () => {
     if (!orderId) return
     
     try {
       setOtpSubmitting(true)
       const res = await fetch('/api/delivery/otp/send', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({ orderId })
        })
       const payload = (await res.json().catch(() => null)) as { message?: string } | null
        
        if (!res.ok) {
         throw new Error(payload?.message?.trim() || 'Failed to send OTP')
        }
        
        setOtpSent(true)
        setOtpError('')
      } catch (error: unknown) {
        setOtpError(error instanceof Error ? error.message : 'Failed to send OTP')
      } finally {
        setOtpSubmitting(false)
      }
    }
   
   const handleVerifyOtp = async () => {
     if (!orderId || otpInput.length !== 4) return
     
     try {
       setOtpSubmitting(true)
       const res = await fetch('/api/delivery/otp/verify', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({ orderId, otp: otpInput })
        })
       const payload = (await res.json().catch(() => null)) as { message?: string } | null
        
        if (!res.ok) {
         throw new Error(payload?.message?.trim() || 'Invalid OTP')
        }
        
        setOtpVerified(true)
        setOtpSuccess(true)
        setOtpError('')
      } catch (error: unknown) {
        setOtpError(error instanceof Error ? error.message : 'Invalid OTP')
      } finally {
        setOtpSubmitting(false)
      }
    }
   
   // Derive orderId early so cancel handlers can reference it
   const _primaryStop = routePlan?.stops[0] ?? null
   const orderId = safeText(_primaryStop?.orderId) || safeText(assignment?.order?._id) || safeText(assignment?._id)

   const handleRequestCancelOtp = async () => {
     if (!orderId) return
     setCancelSubmitting(true)
     setCancelError('')
     try {
       const res = await fetch('/api/delivery/cancel-order', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         credentials: 'include',
         body: JSON.stringify({ action: 'request-otp', orderId }),
       })
       const data = await res.json()
       if (!res.ok) throw new Error(data.message || 'Failed to request cancellation OTP')
       setCancelOtpSent(true)
     } catch (err) {
       setCancelError(err instanceof Error ? err.message : 'Failed to request OTP')
     } finally {
       setCancelSubmitting(false)
     }
   }

   const handleConfirmCancel = async () => {
     if (!orderId || cancelOtpInput.length !== 6) return
     setCancelSubmitting(true)
     setCancelError('')
     try {
       const res = await fetch('/api/delivery/cancel-order', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         credentials: 'include',
         body: JSON.stringify({ action: 'confirm', orderId, otp: cancelOtpInput }),
       })
       const data = await res.json()
       if (!res.ok) throw new Error(data.message || 'Failed to cancel order')
       setShowCancelModal(false)
       setCancelOtpSent(false)
       setCancelOtpInput('')
       void fetchCurrentAssignment()
     } catch (err) {
       setCancelError(err instanceof Error ? err.message : 'Cancellation failed')
     } finally {
       setCancelSubmitting(false)
     }
   }

   const primaryStop = routePlan?.stops[0] ?? null
   const customerLocation = primaryStop?.destination
     ? {
         latitude: primaryStop.destination.latitude,
         longitude: primaryStop.destination.longitude,
       }
     : typeof assignment?.order?.address?.latitude === 'number' &&
         Number.isFinite(assignment.order.address.latitude) &&
         typeof assignment?.order?.address?.longitude === 'number' &&
         Number.isFinite(assignment.order.address.longitude)
       ? {
           latitude: assignment.order.address.latitude,
           longitude: assignment.order.address.longitude,
         }
       : null

  const orderNumber = orderId ? orderNumberFromId(orderId) : 'Active delivery'
  const customerName = safeText(primaryStop?.customerName) || safeText(assignment?.order?.user?.name) || safeText(assignment?.order?.address?.fullName) || 'Freshiby Customer'
  const mobile = safeText(primaryStop?.mobile) || safeText(assignment?.order?.user?.mobile) || safeText(assignment?.order?.address?.mobile) || 'N/A'
  const fullAddress =
    safeText(primaryStop?.fullAddress) ||
    safeText(assignment?.order?.address?.fullAddress) ||
    [
      safeText(assignment?.order?.address?.city),
      safeText(assignment?.order?.address?.state),
      safeText(assignment?.order?.address?.pincode),
    ]
      .filter(Boolean)
      .join(', ') ||
    'Address unavailable'
  const storeName =
    safeText(primaryStop?.storeName) ||
    safeText(assignment?.order?.store?.storeProfile?.name) ||
    safeText(assignment?.order?.store?.name) ||
    'Freshiby Store'
  const itemCount =
    typeof primaryStop?.itemCount === 'number'
      ? Math.max(1, Math.round(primaryStop.itemCount))
      : (assignment?.order?.items ?? []).reduce((sum, item) => sum + Math.max(1, item.quantity ?? 1), 0)
  const totalAmount =
    typeof primaryStop?.totalAmount === 'number'
      ? primaryStop.totalAmount
      : typeof assignment?.order?.totalAmount === 'number'
        ? assignment.order.totalAmount
        : 0
  const routeDistance = formatDistance(deliveryBoyLocation, customerLocation)
  const routeStops =
    routePlan?.stops
      .map((stop) => stop.destination)
      .filter((destination): destination is LiveMapLocation => Boolean(destination)) ?? []
  const activeStopCount = routePlan?.stopCount ?? assignments.length ?? 0
  const totalRouteDistance = formatMeters(routePlan?.totalDistanceMeters)
  const totalRouteDuration =
    typeof routePlan?.totalDurationMinutes === 'number' && Number.isFinite(routePlan.totalDurationMinutes)
      ? `${Math.max(1, Math.round(routePlan.totalDurationMinutes))} min`
      : 'Pending'
  const routePath = routePlan?.pathCoordinates ?? null

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.14),transparent_28%),linear-gradient(180deg,#eef8f2_0%,#f6faf8_48%,#edf7f1_100%)] px-4 pb-16 pt-28 dark:bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.18),transparent_20%),linear-gradient(180deg,#07110d_0%,#0b1612_52%,#09110d_100%)] sm:px-6">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.42, ease: QZ_EASE }}
          className="flex items-center justify-between gap-3"
        >
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-full border border-white/55 bg-white/60 px-4 py-2 text-sm font-semibold text-[#335044] shadow-sm backdrop-blur transition hover:-translate-y-0.5 dark:border-white/10 dark:bg-white/5 dark:text-white/70"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to dashboard
          </Link>

          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-800 shadow-sm backdrop-blur dark:border-emerald-400/20 dark:text-emerald-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {assignment ? `${activeStopCount} active stop${activeStopCount === 1 ? '' : 's'}` : 'Waiting for active order'}
          </span>
        </motion.div>

        {errorMessage ? (
          <div className="mt-6 rounded-[1.5rem] border border-red-200 bg-red-500/10 p-5 text-sm text-red-800 shadow-sm dark:border-red-400/20 dark:text-red-200 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <p className="leading-7">{errorMessage}</p>
              <button
                type="button"
                onClick={() => void fetchCurrentAssignment()}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-5 py-3 text-sm font-semibold text-white shadow-[0_20px_44px_-26px_rgba(16,185,129,0.65)] transition hover:-translate-y-0.5 hover:shadow-[0_28px_62px_-32px_rgba(16,185,129,0.75)]"
              >
                <RefreshCcw className="h-4 w-4" />
                Retry
              </button>
            </div>
          </div>
        ) : null}

        <section className="mt-8">
          {loading ? (
            <LoadingCard />
          ) : !assignment ? (
            <div className="rounded-[2rem] border border-white/35 bg-white/55 p-8 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-10">
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/80">
                No live delivery
              </p>
              <h1 className="mt-3 text-3xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white sm:text-4xl">
                There isn&apos;t an accepted order to track right now.
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-[#335044] dark:text-white/60">
                Accept delivery requests from your dashboard and you&apos;ll land back here with the live map,
                recommended stop sequence, and dispatch guidance for up to {maxActiveAssignments} active assignments.
              </p>
              <Link
                href="/dashboard"
                className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-5 py-3 text-sm font-semibold text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] transition hover:-translate-y-0.5 hover:shadow-[0_28px_58px_-30px_rgba(16,185,129,0.72)]"
              >
                Return to assignments
                <ArrowLeft className="h-4 w-4 rotate-180" />
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              <motion.section
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.42, ease: QZ_EASE }}
                className="relative overflow-hidden rounded-[2rem] border border-white/35 bg-white/55 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-7"
              >
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.16),transparent_30%),radial-gradient(circle_at_bottom_left,rgba(163,230,53,0.08),transparent_28%)] opacity-90" />

                <div className="relative flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="max-w-3xl">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/80">
                      Freshiby Dispatch
                    </p>
                    <h1 className="mt-3 text-4xl font-extrabold leading-[1.02] tracking-[-0.045em] text-[#052614] dark:text-white sm:text-[2.9rem]">
                      {orderNumber}
                    </h1>
                    <p className="mt-4 text-sm leading-7 text-[#335044] dark:text-white/60">
                      Your active deliveries are sequenced with Freshiby&apos;s dispatch heuristic so you can see the
                      best next drop before the queue shifts again.
                    </p>
                  </div>

                  <div className="rounded-[1.55rem] border border-emerald-200 bg-emerald-500/10 px-4 py-4 shadow-sm backdrop-blur dark:border-emerald-400/20">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-emerald-800 dark:text-emerald-200">
                      Dispatch Estimate
                    </p>
                    <p className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                      {activeStopCount} stop{activeStopCount === 1 ? '' : 's'}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-emerald-900/70 dark:text-emerald-100/70">
                      {totalRouteDistance} total route • about {totalRouteDuration}
                    </p>
                  </div>
                </div>
              </motion.section>

              <LiveMap
                userLocation={customerLocation}
                deliveryBoyLocation={deliveryBoyLocation}
                routeStops={routeStops}
                routePath={routePath ?? undefined}
              />

               <DeliveryChat
                 orderId={orderId}
                 viewerId={viewer.id}
                 viewerName={viewer.name}
                 viewerImage={viewer.image}
                 viewerRole="deliveryboy"
                 customerName={customerName}
                 customerMobile={mobile === 'N/A' ? '' : mobile}
               />
               
               {/* Mark as Delivered / OTP Verification Section */}
               <AnimatePresence mode="wait">
                 {otpSuccess ? (
                   <motion.div
                     key="success-overlay"
                     initial={{ opacity: 0 }}
                     animate={{ opacity: 1 }}
                     exit={{ opacity: 0 }}
                     transition={{ duration: 0.4, ease: QZ_EASE }}
                     className="fixed inset-0 z-[100] flex items-center justify-center bg-[#02130b]/80 backdrop-blur-xl"
                   >
                     <motion.div
                       initial={{ scale: 0.8, opacity: 0, y: 30 }}
                       animate={{ scale: 1, opacity: 1, y: 0 }}
                       transition={{ duration: 0.6, ease: QZ_EASE, delay: 0.15 }}
                       className="mx-4 w-full max-w-lg rounded-[2.5rem] border border-emerald-400/30 bg-[radial-gradient(circle_at_30%_20%,rgba(16,185,129,0.25),transparent_55%),radial-gradient(circle_at_80%_80%,rgba(163,230,53,0.15),transparent_50%),#0b1612] p-10 text-center shadow-[0_50px_140px_-40px_rgba(16,185,129,0.45)]"
                     >
                       {/* Success checkmark */}
                       <motion.div
                         initial={{ scale: 0 }}
                         animate={{ scale: 1 }}
                         transition={{ duration: 0.5, ease: QZ_EASE, delay: 0.3 }}
                         className="mx-auto grid h-28 w-28 place-items-center rounded-full border border-emerald-400/30 bg-emerald-500/15 shadow-[0_0_80px_-20px_rgba(16,185,129,0.6)]"
                       >
                         <motion.div
                           animate={{ scale: [1, 1.08, 1] }}
                           transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                         >
                           <CheckCircle2 className="h-14 w-14 text-emerald-400" />
                         </motion.div>
                       </motion.div>

                       {/* Confetti particles */}
                       <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[2.5rem]">
                         {Array.from({ length: 20 }).map((_, i) => {
                           const colors = ['#10b981', '#a3e635', '#34d399', '#22c55e', '#4ade80', '#86efac']
                           const angle = (i / 20) * Math.PI * 2
                           const radius = 80 + (i % 5) * 15
                           return (
                             <motion.span
                               key={i}
                               initial={{ opacity: 0, x: '50%', y: '40%' }}
                               animate={{
                                 opacity: [0, 1, 0],
                                 x: `calc(50% + ${Math.cos(angle) * radius}px)`,
                                 y: `calc(40% + ${Math.sin(angle) * radius}px)`,
                                 rotate: (i * 50) % 360,
                               }}
                               transition={{ duration: 1.4, ease: QZ_EASE, delay: 0.4 + i * 0.03 }}
                               className="absolute h-2 w-3 rounded-sm"
                               style={{ background: colors[i % colors.length] }}
                             />
                           )
                         })}
                       </div>

                       <motion.h2
                         initial={{ opacity: 0, y: 10 }}
                         animate={{ opacity: 1, y: 0 }}
                         transition={{ delay: 0.55, duration: 0.5 }}
                         className="mt-8 text-3xl font-extrabold tracking-[-0.04em] text-white"
                        >
                          Delivery Successful!
                        </motion.h2>
                       <motion.p
                         initial={{ opacity: 0, y: 10 }}
                         animate={{ opacity: 1, y: 0 }}
                         transition={{ delay: 0.7, duration: 0.5 }}
                         className="mt-3 text-sm leading-7 text-white/60"
                        >
                          Order marked as delivered. Redirecting to your dashboard in a moment...
                        </motion.p>

                       {/* Loading bar */}
                       <motion.div
                         className="mx-auto mt-6 h-1.5 w-48 overflow-hidden rounded-full bg-white/10"
                       >
                         <motion.div
                           initial={{ width: '0%' }}
                           animate={{ width: '100%' }}
                            transition={{ duration: 5.2, ease: 'linear', delay: 0.5 }}
                           className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-lime-400"
                         />
                       </motion.div>
                     </motion.div>
                   </motion.div>
                 ) : !otpVerified ? (
                   <motion.div
                     key="otp-section"
                     initial={{ opacity: 0, y: 12 }}
                     animate={{ opacity: 1, y: 0 }}
                     transition={{ duration: 0.35, ease: QZ_EASE }}
                     className="rounded-[1.85rem] border border-white/35 bg-white/55 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-7"
                   >
                     <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                       <div>
                         <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/80">
                           Delivery Confirmation
                         </p>
                         <h2 className="mt-2 text-xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                           {otpSent ? 'Enter Verification Code' : 'Complete This Delivery'}
                         </h2>
                         <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
                           {otpSent
                             ? 'Ask the customer for the 4-digit OTP sent to their email.'
                             : 'Click the button below to send a verification OTP to the customer and confirm delivery.'}
                         </p>
                       </div>
                     </div>

                     <div className="mt-6">
                       <AnimatePresence mode="wait">
                         {!otpSent ? (
                           <motion.div
                             key="mark-btn"
                             initial={{ opacity: 0, y: 8 }}
                             animate={{ opacity: 1, y: 0 }}
                             exit={{ opacity: 0, y: -8 }}
                             transition={{ duration: 0.25 }}
                           >
                             <button
                               type="button"
                               onClick={handleSendOtp}
                                disabled={otpSubmitting || !orderId}
                               className="inline-flex w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-6 py-4 text-base font-bold text-white shadow-[0_22px_55px_-26px_rgba(16,185,129,0.75)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_30px_70px_-28px_rgba(16,185,129,0.85)] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                             >
                                {otpSubmitting ? (
                                  <RefreshCcw className="h-5 w-5 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="h-5 w-5" />
                               )}
                               Mark as Delivered
                             </button>
                           </motion.div>
                         ) : (
                           <motion.div
                             key="otp-input"
                             initial={{ opacity: 0, y: 8 }}
                             animate={{ opacity: 1, y: 0 }}
                             exit={{ opacity: 0, y: -8 }}
                             transition={{ duration: 0.25 }}
                             className="space-y-4"
                           >
                             <div className="flex flex-col gap-2">
                               <label className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                                 OTP sent to customer
                               </label>
                               <input
                                 type="text"
                                 inputMode="numeric"
                                 value={otpInput}
                                 onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                 maxLength={4}
                                 className="w-full rounded-2xl border border-emerald-200 bg-white/70 px-5 py-4 text-center text-2xl font-extrabold tracking-[0.4em] text-[#052614] shadow-sm backdrop-blur transition-all focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/30 dark:border-emerald-400/20 dark:bg-white/5 dark:text-white sm:w-56"
                                 placeholder="• • • •"
                                 autoFocus
                               />
                             </div>

                             <div className="flex flex-col gap-3 sm:flex-row">
                               <button
                                 type="button"
                                 onClick={handleVerifyOtp}
                                  disabled={otpSubmitting || otpInput.length !== 4}
                                 className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-6 py-3.5 text-sm font-bold text-white shadow-[0_18px_44px_-22px_rgba(16,185,129,0.7)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_26px_60px_-28px_rgba(16,185,129,0.8)] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                               >
                                  {otpSubmitting ? (
                                    <RefreshCcw className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="h-4 w-4" />
                                 )}
                                 Verify &amp; Complete
                               </button>
                               <button
                                 type="button"
                                 onClick={() => {
                                   setOtpSent(false)
                                   setOtpInput('')
                                   setOtpError('')
                                 }}
                                 className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-5 py-3.5 text-sm font-semibold text-[#335044] shadow-sm backdrop-blur transition hover:-translate-y-0.5 dark:border-white/10 dark:bg-white/5 dark:text-white/70 sm:w-auto"
                               >
                                 Resend OTP
                               </button>
                             </div>
                           </motion.div>
                         )}
                       </AnimatePresence>

                       {otpError ? (
                         <motion.div
                           initial={{ opacity: 0, y: 6 }}
                           animate={{ opacity: 1, y: 0 }}
                           className="mt-4 rounded-2xl border border-red-200 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-800 shadow-sm backdrop-blur dark:border-red-400/20 dark:text-red-200"
                         >
                           {otpError}
                         </motion.div>
                       ) : null}
                     </div>
                   </motion.div>
                 ) : null}
               </AnimatePresence>

              {locationError ? (
                <div className="rounded-[1.35rem] border border-amber-200 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-800 shadow-sm backdrop-blur dark:border-amber-400/20 dark:text-amber-200">
                  {locationError}
                </div>
              ) : null}

              {!customerLocation ? (
                <div className="rounded-[1.35rem] border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#335044] shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-white/60">
                  This order does not have destination coordinates yet, so the map can only track the rider&apos;s live
                  position until the address is saved with latitude and longitude.
                </div>
              ) : null}

              <section className="grid gap-4 lg:grid-cols-2">
                <DetailTile
                  title="Next Customer"
                  value={customerName}
                  description={mobile === 'N/A' ? 'Mobile number unavailable' : mobile}
                  Icon={User2}
                />
                <DetailTile title="Next Stop" value={fullAddress} description="Recommended destination" Icon={MapPin} />
                <DetailTile
                  title="Store"
                  value={storeName}
                  description={`${itemCount || 1} item${itemCount === 1 ? '' : 's'} in this order`}
                  Icon={Store}
                />
                <DetailTile
                  title="Order Value"
                  value={money(totalAmount)}
                  description={
                    customerLocation ? 'Coordinates locked for live delivery' : 'Waiting for saved destination coordinates'
                  }
                  Icon={BadgeIndianRupee}
                />
              </section>

              <section className="grid gap-4 lg:grid-cols-3">
                <DetailTile title="Contact" value={mobile} description="Use this if you need to reach the customer" Icon={Phone} />
                <DetailTile
                  title="Route Queue"
                  value={`${activeStopCount}`}
                  description={`Active stop${activeStopCount === 1 ? '' : 's'} currently in your route`}
                  Icon={Package2}
                />
                <DetailTile
                  title="Next Leg"
                  value={routeDistance}
                  description={deliveryBoyLocation ? 'Distance to the next recommended drop' : 'Enable location access to keep your route live'}
                  Icon={Navigation}
                />
              </section>

              {routePlan?.stops.length ? (
                <section className="rounded-[1.85rem] border border-white/35 bg-white/55 p-5 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                        Dispatch Queue
                      </p>
                      <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                        Recommended stop order
                      </h2>
                    </div>
                    <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-800 shadow-sm backdrop-blur dark:border-emerald-400/20 dark:text-emerald-200">
                      {routePlan.delayedStopCount ? `${routePlan.delayedStopCount} late risk` : 'On-time route'}
                    </span>
                  </div>

                  <div className="mt-5 space-y-4">
                    {routePlan.stops.map((stop) => (
                      <div
                        key={stop.assignmentId}
                        className="rounded-[1.55rem] border border-white/55 bg-white/60 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5"
                      >
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                          <div className="flex items-start gap-4">
                            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-emerald-200 bg-emerald-500/10 text-sm font-extrabold text-emerald-700 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
                              {stop.sequence}
                            </div>
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
                                {stop.orderNumber ?? `Stop ${stop.sequence}`}
                              </p>
                              <p className="mt-2 text-lg font-bold tracking-[-0.02em] text-[#052614] dark:text-white">
                                {safeText(stop.customerName) || 'Freshiby Customer'}
                              </p>
                              <p className="mt-2 text-sm leading-6 text-[#335044] dark:text-white/60">
                                {safeText(stop.fullAddress) || 'Address unavailable'}
                              </p>
                            </div>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-3">
                            <div className="rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#052614] shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-white">
                              Est. ETA {formatEta(stop.estimatedArrivalAt)}
                            </div>
                            <div className="rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#052614] shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-white">
                              Leg {formatMeters(stop.legDistanceMeters)}
                            </div>
                            <div
                              className={`rounded-2xl border px-4 py-3 text-sm font-semibold shadow-sm backdrop-blur ${
                                stop.isLate
                                  ? 'border-amber-200 bg-amber-500/10 text-amber-800 dark:border-amber-400/20 dark:text-amber-200'
                                  : 'border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200'
                              }`}
                            >
                              {stop.isLate ? `${stop.latenessMinutes} min late risk` : 'On time'}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              <div className="rounded-[1.65rem] border border-white/35 bg-white/55 p-5 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                      Delivery controls
                    </p>
                    <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
                      This page updates in realtime when your assignment status changes. As you accept multiple orders,
                      the stop queue is re-optimized automatically so your next drop stays visible first.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void fetchCurrentAssignment()}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#335044] shadow-sm backdrop-blur transition hover:-translate-y-0.5 dark:border-white/10 dark:bg-white/5 dark:text-white/70"
                  >
                    <Route className="h-4 w-4" />
                    Refresh delivery
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCancelModal(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-800 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-red-500/15 dark:border-red-400/20 dark:text-red-200 dark:hover:bg-red-500/12"
                  >
                    <XCircle className="h-4 w-4" />
                    Cancel Order
                  </button>
                </div>
              </div>

              {/* Cancel Order OTP Modal */}
              <AnimatePresence>
                {showCancelModal && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4"
                    onClick={(e) => { if (e.target === e.currentTarget) { setShowCancelModal(false); setCancelOtpSent(false); setCancelOtpInput(''); setCancelError('') } }}
                  >
                    <motion.div
                      initial={{ opacity: 0, scale: 0.92, y: 20 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.92, y: 20 }}
                      transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                      className="relative w-full max-w-md overflow-hidden rounded-[2rem] border border-white/35 bg-white/95 p-8 shadow-2xl backdrop-blur-2xl dark:border-white/10 dark:bg-[#0f1814]/95"
                    >
                      <button
                        onClick={() => { setShowCancelModal(false); setCancelOtpSent(false); setCancelOtpInput(''); setCancelError('') }}
                        className="absolute right-5 top-5 rounded-full p-1.5 text-black/30 transition hover:bg-black/5 hover:text-black/60 dark:text-white/30 dark:hover:bg-white/10 dark:hover:text-white/60"
                      >
                        <XCircle className="h-5 w-5" />
                      </button>

                      <div className="text-center">
                        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-red-500 to-orange-500 shadow-[0_18px_50px_-20px_rgba(239,68,68,0.6)]">
                          <XCircle className="h-8 w-8 text-white" />
                        </div>
                        <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                          Cancel This Order
                        </h2>
                        <p className="mt-2 text-sm text-[#6b8176] dark:text-white/50">
                          {cancelOtpSent
                            ? 'A 6-digit OTP has been sent to your registered email. Enter it below to confirm cancellation.'
                            : 'An OTP will be sent to your email to verify this cancellation. The customer and admin will be notified.'}
                        </p>
                      </div>

                      <div className="mt-6">
                        {!cancelOtpSent ? (
                          <button
                            onClick={handleRequestCancelOtp}
                            disabled={cancelSubmitting}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-red-500 to-orange-500 py-4 text-sm font-bold text-white shadow-[0_18px_40px_-20px_rgba(239,68,68,0.55)] transition hover:-translate-y-0.5 disabled:opacity-60"
                          >
                            {cancelSubmitting ? (
                              <RefreshCcw className="h-5 w-5 animate-spin" />
                            ) : (
                              <XCircle className="h-5 w-5" />
                            )}
                            Send Cancellation OTP
                          </button>
                        ) : (
                          <div className="space-y-4">
                            <input
                              type="text"
                              inputMode="numeric"
                              value={cancelOtpInput}
                              onChange={(e) => setCancelOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              maxLength={6}
                              className="w-full rounded-2xl border border-red-200 bg-white/70 px-5 py-4 text-center text-2xl font-extrabold tracking-[0.4em] text-[#052614] shadow-sm backdrop-blur transition-all focus:border-red-400 focus:outline-none focus:ring-2 focus:ring-red-400/30 dark:border-red-400/20 dark:bg-white/5 dark:text-white"
                              placeholder="• • • • • •"
                              autoFocus
                            />
                            <div className="flex gap-3">
                              <button
                                onClick={handleConfirmCancel}
                                disabled={cancelSubmitting || cancelOtpInput.length !== 6}
                                className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-red-500 to-orange-500 py-3.5 text-sm font-bold text-white shadow-[0_18px_40px_-20px_rgba(239,68,68,0.55)] transition hover:-translate-y-0.5 disabled:opacity-60"
                              >
                                {cancelSubmitting ? (
                                  <RefreshCcw className="h-4 w-4 animate-spin" />
                                ) : (
                                  <XCircle className="h-4 w-4" />
                                )}
                                Confirm Cancel
                              </button>
                              <button
                                onClick={() => { setCancelOtpSent(false); setCancelOtpInput(''); setCancelError('') }}
                                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-5 py-3.5 text-sm font-semibold text-[#335044] shadow-sm backdrop-blur transition hover:-translate-y-0.5 dark:border-white/10 dark:bg-white/5 dark:text-white/70"
                              >
                                Resend
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {cancelError && (
                        <div className="mt-4 rounded-2xl border border-red-200 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-800 dark:border-red-400/20 dark:text-red-200">
                          {cancelError}
                        </div>
                      )}
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}

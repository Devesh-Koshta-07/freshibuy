'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Bike, MapPinned, Navigation, PackageCheck, Radio, RefreshCcw, IndianRupee, Banknote, Wallet, ChevronDown } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import toast from 'react-hot-toast'

import AssignmentCard from '@/components/admin/AssignmentCard'
import { REALTIME_EVENTS } from '@/lib/realtimeEvents'
import { getSocket } from '@/lib/socket'

type DeliveryAssignmentItem = {
  _id: string
  status: 'broadcasted' | 'assigned' | 'completed'
  canAccept?: boolean
  createdAt?: string
  order?: {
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

const QZ_EASE: readonly [number, number, number, number] = [0.22, 1, 0.36, 1]

const safeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
const money = (amount: number) =>
  `${'\u20B9'}${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.max(0, amount))}`

const orderNumberFromId = (id: string) => {
  const tail = id.slice(-6)
  const numeric = Number.parseInt(tail, 16)
  const stable = Number.isFinite(numeric) ? numeric % 100000 : 0
  return `#QZ${String(stable).padStart(5, '0')}`
}

/** Haversine distance between two coordinates in kilometers */
const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const toRad = (v: number) => (v * Math.PI) / 180
  const R = 6371
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

const formatDistanceShort = (km: number) => {
  if (km < 1) return `${Math.max(50, Math.round(km * 1000))} m`
  return `${km.toFixed(km >= 10 ? 0 : 1)} km`
}

const GlassStat = ({
  title,
  value,
  Icon,
}: {
  title: string
  value: string
  Icon: React.ComponentType<{ className?: string }>
}) => (
  <div className="rounded-[1.65rem] border border-white/35 bg-white/55 p-5 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-6">
    <div className="flex items-center gap-4">
      <div className="grid h-12 w-12 place-items-center rounded-2xl border border-white/55 bg-white/60 text-emerald-700 shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-emerald-200">
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
          {title}
        </p>
        <p className="mt-1 text-2xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">{value}</p>
      </div>
    </div>
  </div>
)

function AssignmentSkeleton() {
  return (
    <div className="rounded-[2rem] border border-white/35 bg-white/55 p-5 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-6">
      <div className="animate-pulse space-y-4">
        <div className="h-3 w-28 rounded-full bg-black/5 dark:bg-white/10" />
        <div className="h-8 w-44 rounded-full bg-black/5 dark:bg-white/10" />
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-28 rounded-[1.65rem] bg-black/5 dark:bg-white/10" />
          <div className="h-28 rounded-[1.65rem] bg-black/5 dark:bg-white/10" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="h-12 rounded-2xl bg-black/5 dark:bg-white/10" />
          <div className="h-12 rounded-2xl bg-black/5 dark:bg-white/10" />
        </div>
      </div>
    </div>
  )
}

export default function DeliveryBoyDashboard() {
  const router = useRouter()
  const reduceMotion = useReducedMotion()
  const [assignments, setAssignments] = useState<DeliveryAssignmentItem[]>([])
  const [currentAssignment, setCurrentAssignment] = useState<DeliveryAssignmentItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [busyAssignmentId, setBusyAssignmentId] = useState<string | null>(null)
  const [busyAction, setBusyAction] = useState<'accept' | 'reject' | null>(null)

  // Earnings state
  const [earningsData, setEarningsData] = useState<{
    periods: Record<
      string,
      {
        totalOrderValue: number
        totalOrders: number
        commission: number
        commissionPending: number
        commissionPaid: number
        codCash: number
        codToReturn: number
        codOrders: number
        onlineOrders: number
        commissionPercent: number
      }
    >
    balances: {
      commissionPendingFromAdmin: number
      commissionPaidByAdmin: number
      codPendingToAdmin: number
      moneyGivenToAdmin: number
    }
    dailyTrend: Array<{
      date: string
      orderValue: number
      commissionEarned: number
      codCollected: number
      moneyGivenToAdmin: number
      paidByAdmin: number
    }>
    recentDeliveries: Array<{
      _id: string
      totalAmount: number
      paymentMethod: string
      commission: number
      deliveryAt: string | null
      customerName: string
      city: string
      itemCount: number
      payoutStatus: 'paid' | 'pending'
      cashToAdminStatus: 'collected' | 'pending' | 'not_applicable'
    }>
    recentCollections: Array<{
      _id: string
      amount: number
      collectedAt: string | null
      notes: string
    }>
    recentPayouts: Array<{
      _id: string
      amount: number
      cadence: string
      paidAt: string | null
      notes: string
      orderCount: number
    }>
  } | null>(null)
  const [earningsOpen, setEarningsOpen] = useState(false)

  // Geolocation for proximity sorting
  const [riderLocation, setRiderLocation] = useState<{ latitude: number; longitude: number } | null>(null)
  const geoWatchRef = useRef<number | null>(null)

  const fetchAssignments = useCallback(async () => {
    try {
      setLoading(true)
      setErrorMessage(null)
      const res = await fetch('/api/delivery/get-assignments', { cache: 'no-store' })
      const data = await res.json().catch(() => [])
      if (!res.ok) {
        throw new Error(typeof data?.message === 'string' ? data.message : 'Failed to load delivery assignments.')
      }
      setAssignments(Array.isArray(data) ? data : [])
    } catch (error: unknown) {
      setAssignments([])
      setErrorMessage(error instanceof Error ? error.message : 'Failed to load delivery assignments.')
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchCurrentAssignment = useCallback(async () => {
    try {
      const res = await fetch('/api/delivery/current-order', { cache: 'no-store' })
      const data = (await res.json().catch(() => ({}))) as {
        active?: boolean
        assignment?: DeliveryAssignmentItem
        message?: string
      }

      if (!res.ok) {
        throw new Error(typeof data?.message === 'string' ? data.message : 'Failed to load current delivery.')
      }

      if (data?.active && data.assignment && typeof data.assignment === 'object') {
        setCurrentAssignment(data.assignment)
        return
      }

      setCurrentAssignment(null)
    } catch {
      setCurrentAssignment(null)
    }
  }, [])

  const fetchEarnings = useCallback(async () => {
    try {
      const res = await fetch('/api/delivery/earnings', { cache: 'no-store' })
      if (res.ok) {
        const json = await res.json()
        setEarningsData(json)
      }
    } catch { /* silent */ }
  }, [])

  const refreshDashboard = useCallback(async () => {
    await Promise.allSettled([fetchAssignments(), fetchCurrentAssignment(), fetchEarnings()])
  }, [fetchAssignments, fetchCurrentAssignment, fetchEarnings])

  useEffect(() => {
    void refreshDashboard()
  }, [refreshDashboard])

  // Start geolocation watch for proximity sorting
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return

    geoWatchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        if (pos.coords.accuracy <= 500) {
          setRiderLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude })
        }
      },
      () => { /* silent – proximity is optional */ },
      { enableHighAccuracy: true, maximumAge: 10000 },
    )

    return () => {
      if (geoWatchRef.current !== null) {
        navigator.geolocation.clearWatch(geoWatchRef.current)
      }
    }
  }, [])

  useEffect(() => {
    const socket = getSocket()
    const handleAssignmentsRefresh = () => {
      void refreshDashboard()
    }
    const handleConnect = () => {
      void refreshDashboard()
    }

    socket.on(REALTIME_EVENTS.deliveryAssignmentsRefresh, handleAssignmentsRefresh)
    socket.on('connect', handleConnect)

    return () => {
      socket.off(REALTIME_EVENTS.deliveryAssignmentsRefresh, handleAssignmentsRefresh)
      socket.off('connect', handleConnect)
    }
  }, [refreshDashboard])

  const handleAction = async (assignmentId: string, action: 'accept' | 'reject') => {
    try {
      setBusyAssignmentId(assignmentId)
      setBusyAction(action)

      const res = await fetch(`/api/delivery/assignments/${encodeURIComponent(assignmentId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data?.message === 'string' ? data.message : 'Assignment action failed.')
      }

      toast.success(typeof data?.message === 'string' ? data.message : 'Assignment updated.')
      await refreshDashboard()
      if (action === 'accept') {
        router.push('/delivery/current-order')
      }
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Assignment action failed.')
    } finally {
      setBusyAssignmentId(null)
      setBusyAction(null)
    }
  }

  /** Compute distance from rider to an assignment's delivery address */
  const getDistanceKm = useCallback((a: DeliveryAssignmentItem): number | null => {
    if (!riderLocation) return null
    const lat = a.order?.address?.latitude
    const lon = a.order?.address?.longitude
    if (typeof lat !== 'number' || typeof lon !== 'number') return null
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
    return haversineKm(riderLocation.latitude, riderLocation.longitude, lat, lon)
  }, [riderLocation])

  const activeAssignments = (() => {
    const seen = new Set<string>()
    const list: DeliveryAssignmentItem[] = []

    if (currentAssignment?._id) {
      seen.add(currentAssignment._id)
      list.push(currentAssignment)
    }

    assignments.forEach((assignment) => {
      if (assignment.status !== 'assigned' || seen.has(assignment._id)) return
      seen.add(assignment._id)
      list.push(assignment)
    })

    return list
  })()

  const activeAssignmentIds = new Set(activeAssignments.map((assignment) => assignment._id))

  // Pending assignments sorted by proximity (closest first)
  const pendingAssignments = assignments
    .filter(
      (assignment) => assignment.status === 'broadcasted' && !activeAssignmentIds.has(assignment._id),
    )
    .map((a) => ({ ...a, _distanceKm: getDistanceKm(a) }))
    .sort((a, b) => {
      if (a._distanceKm === null && b._distanceKm === null) return 0
      if (a._distanceKm === null) return 1
      if (b._distanceKm === null) return -1
      return a._distanceKm - b._distanceKm
    })

  // Find the closest pending assignment id for the "Closest" badge
  const closestPendingId = pendingAssignments.length > 0 && pendingAssignments[0]._distanceKm !== null
    ? pendingAssignments[0]._id
    : null

  const totalRequests = assignments.length
  const cityCount = new Set(
    [...activeAssignments, ...pendingAssignments]
      .map((assignment) => safeText(assignment.order?.address?.city))
      .filter(Boolean),
  ).size

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.14),transparent_28%),linear-gradient(180deg,#eef8f2_0%,#f6faf8_48%,#edf7f1_100%)] px-4 pb-16 pt-28 dark:bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.18),transparent_20%),linear-gradient(180deg,#07110d_0%,#0b1612_52%,#09110d_100%)] sm:px-6">
      <div className="mx-auto max-w-6xl">
        <motion.header
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.5, ease: QZ_EASE }}
          className="max-w-3xl"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
            FRESHIBY Dispatch
          </p>
          <h1 className="mt-2 text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] text-[#052614] dark:text-white sm:text-[2.85rem]">
            Delivery Assignments
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#335044] dark:text-white/60">
            Review new delivery requests, accept the one you want to take, and keep your live queue clean without
            losing the premium operations feel of the admin console.
          </p>
        </motion.header>

        <section className="mt-8 grid gap-4 md:grid-cols-3">
          <GlassStat title="Open Requests" value={String(pendingAssignments.length)} Icon={Radio} />
          <GlassStat title="Active Drops" value={String(activeAssignments.length)} Icon={PackageCheck} />
          <GlassStat title="Service Zones" value={String(cityCount || 0)} Icon={MapPinned} />
        </section>

        {/* ── Earnings Panel ── */}
        <section className="mt-8">
          <button
            type="button"
            onClick={() => setEarningsOpen((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-[1.65rem] border border-white/35 bg-white/55 p-5 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl transition hover:bg-white/65 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/[0.07] sm:p-6"
          >
            <div className="flex items-center gap-4">
              <div className="grid h-12 w-12 place-items-center rounded-2xl border border-emerald-200 bg-emerald-500/12 text-emerald-700 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
                <Wallet className="h-5 w-5" />
              </div>
              <div className="text-left">
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">My Earnings</p>
                <p className="mt-1 text-2xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                  {earningsData ? `₹${(earningsData.periods?.today?.commission ?? 0).toLocaleString('en-IN')} today` : '...'}
                </p>
              </div>
            </div>
            <ChevronDown className={`h-5 w-5 text-[#6b8176] transition-transform duration-300 dark:text-white/45 ${earningsOpen ? 'rotate-180' : ''}`} />
          </button>

          {earningsOpen && earningsData && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              transition={{ duration: reduceMotion ? 0 : 0.35, ease: QZ_EASE }}
              className="mt-4 space-y-5"
            >
              {/* Commission Cards */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {(['today', 'yesterday', 'sevenDays', 'lifetime'] as const).map((key) => {
                  const labels: Record<string, string> = { today: 'Today', yesterday: 'Yesterday', sevenDays: '7 Days', lifetime: 'Lifetime' }
                  const p = earningsData.periods?.[key]
                  return (
                    <div key={key} className="rounded-[1.55rem] border border-white/35 bg-white/55 p-4 shadow-sm backdrop-blur-2xl dark:border-white/10 dark:bg-white/5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">{labels[key]}</p>
                      <p className="mt-1 text-xl font-extrabold tabular-nums text-[#052614] dark:text-white">₹{(p?.commission ?? 0).toLocaleString('en-IN')}</p>
                      <p className="mt-1 text-[10px] text-[#6b8176] dark:text-white/40">{p?.totalOrders ?? 0} deliveries</p>
                    </div>
                  )
                })}
              </div>

              {/* COD + Online split */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex items-center gap-4 rounded-[1.55rem] border border-orange-200/40 bg-orange-500/[0.06] p-5 dark:border-orange-400/15 dark:bg-orange-500/[0.04]">
                  <div className="grid h-11 w-11 place-items-center rounded-2xl border border-orange-200 bg-orange-500/12 text-orange-700 dark:border-orange-400/20 dark:text-orange-200">
                    <Banknote className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-orange-700/80 dark:text-orange-200/70">COD Cash to Return</p>
                    <p className="mt-0.5 text-lg font-extrabold tabular-nums text-orange-800 dark:text-orange-100">
                      ₹{(earningsData.periods?.lifetime?.codToReturn ?? 0).toLocaleString('en-IN')}
                    </p>
                    <p className="text-[10px] text-orange-700/60 dark:text-orange-200/50">{earningsData.periods?.lifetime?.codOrders ?? 0} COD orders total</p>
                  </div>
                </div>

                <div className="flex items-center gap-4 rounded-[1.55rem] border border-emerald-200/40 bg-emerald-500/[0.06] p-5 dark:border-emerald-400/15 dark:bg-emerald-500/[0.04]">
                  <div className="grid h-11 w-11 place-items-center rounded-2xl border border-emerald-200 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/20 dark:text-emerald-200">
                    <IndianRupee className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-700/80 dark:text-emerald-200/70">Lifetime Commission</p>
                    <p className="mt-0.5 text-lg font-extrabold tabular-nums text-emerald-800 dark:text-emerald-100">
                      ₹{(earningsData.periods?.lifetime?.commission ?? 0).toLocaleString('en-IN')}
                    </p>
                    <p className="text-[10px] text-emerald-700/60 dark:text-emerald-200/50">{earningsData.periods?.lifetime?.commissionPercent ?? 10}% rate</p>
                  </div>
                </div>
              </div>

              {/* Recent Deliveries */}
              {earningsData.recentDeliveries?.length > 0 && (
                <div className="rounded-[1.65rem] border border-white/35 bg-white/55 p-5 shadow-sm backdrop-blur-2xl dark:border-white/10 dark:bg-white/5">
                  <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">Recent Deliveries</p>
                  <div className="space-y-2">
                    {earningsData.recentDeliveries.map((d) => (
                      <div key={d._id} className="flex flex-col gap-2 rounded-2xl border border-white/40 bg-white/60 px-4 py-3 dark:border-white/10 dark:bg-white/5 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-sm font-bold text-[#052614] dark:text-white">{d.customerName}</p>
                          <p className="text-[11px] text-[#6b8176] dark:text-white/45">{d.city} · {d.itemCount} items · {d.paymentMethod.toUpperCase()}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">+₹{d.commission}</p>
                          <p className="text-[10px] text-[#6b8176] dark:text-white/40">of ₹{d.totalAmount}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </section>

        {errorMessage ? (
          <div className="mt-6 rounded-[1.5rem] border border-red-200 bg-red-500/10 p-5 text-sm text-red-800 shadow-sm dark:border-red-400/20 dark:text-red-200 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <p className="leading-7">{errorMessage}</p>
              <button
                type="button"
                onClick={() => void refreshDashboard()}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-5 py-3 text-sm font-semibold text-white shadow-[0_20px_44px_-26px_rgba(16,185,129,0.65)] transition hover:-translate-y-0.5 hover:shadow-[0_28px_62px_-32px_rgba(16,185,129,0.75)]"
              >
                <RefreshCcw className="h-4 w-4" />
                Retry
              </button>
            </div>
          </div>
        ) : null}

        <section className="mt-10 space-y-10">
          <div>
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                  Live Queue
                </p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                  Active Assignment{activeAssignments.length !== 1 ? 's' : ''}
                </h2>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-800 shadow-sm backdrop-blur dark:border-emerald-400/20 dark:text-emerald-200">
                <Bike className="h-3.5 w-3.5" />
                {activeAssignments.length ? 'On route' : 'Standby'}
              </span>
            </div>

            {loading ? (
              <AssignmentSkeleton />
            ) : activeAssignments.length ? (
              <div className="space-y-5">
                {activeAssignments.map((activeA, idx) => {
                  const aOrderId = safeText(activeA.order?._id) || safeText(activeA._id)
                  const aOrderNumber = aOrderId ? orderNumberFromId(aOrderId) : 'Active delivery'
                  const aCustomerName =
                    safeText(activeA.order?.user?.name) ||
                    safeText(activeA.order?.address?.fullName) ||
                    'Freshiby Customer'
                  const aAddress =
                    safeText(activeA.order?.address?.fullAddress) ||
                    [
                      safeText(activeA.order?.address?.city),
                      safeText(activeA.order?.address?.state),
                      safeText(activeA.order?.address?.pincode),
                    ]
                      .filter(Boolean)
                      .join(', ') ||
                    'Address unavailable'
                  const aItemCount = (activeA.order?.items ?? []).reduce(
                    (sum, item) => sum + Math.max(1, item.quantity ?? 1),
                    0,
                  )
                  const aDist = getDistanceKm(activeA)

                  return (
                    <motion.div
                      key={activeA._id}
                      initial={{ opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: reduceMotion ? 0 : 0.42, delay: idx * 0.08, ease: QZ_EASE }}
                      className="relative overflow-hidden rounded-[2rem] border border-white/35 bg-white/55 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-7"
                    >
                      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.16),transparent_30%),radial-gradient(circle_at_bottom_left,rgba(163,230,53,0.08),transparent_28%)] opacity-90" />

                      <div className="relative">
                        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                          <div className="max-w-2xl">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-emerald-700/85 dark:text-emerald-300/80">
                              Active Delivery {activeAssignments.length > 1 ? `${idx + 1} of ${activeAssignments.length}` : ''}
                            </p>
                            <h3 className="mt-3 text-3xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">
                              {aOrderNumber}
                            </h3>
                            {aDist !== null && (
                              <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 shadow-sm dark:border-sky-400/20 dark:text-sky-200">
                                <Navigation className="h-3 w-3" />
                                {formatDistanceShort(aDist)} away
                              </span>
                            )}
                          </div>

                          <Link
                            href="/delivery/current-order"
                            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-5 py-3 text-sm font-semibold text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] transition hover:-translate-y-0.5 hover:shadow-[0_28px_58px_-30px_rgba(16,185,129,0.72)]"
                          >
                            Open Live Delivery
                            <ArrowRight className="h-4 w-4" />
                          </Link>
                        </div>

                        <div className="mt-6 grid gap-4 lg:grid-cols-3">
                          <div className="rounded-[1.55rem] border border-white/55 bg-white/60 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
                              Customer
                            </p>
                            <p className="mt-2 text-lg font-bold tracking-[-0.02em] text-[#052614] dark:text-white">
                              {aCustomerName}
                            </p>
                          </div>

                          <div className="rounded-[1.55rem] border border-white/55 bg-white/60 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
                              Drop Address
                            </p>
                            <p className="mt-2 text-sm font-semibold leading-6 text-[#052614] dark:text-white">
                              {aAddress}
                            </p>
                          </div>

                          <div className="rounded-[1.55rem] border border-white/55 bg-white/60 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
                              Items
                            </p>
                            <p className="mt-2 text-lg font-bold tracking-[-0.02em] text-[#052614] dark:text-white">
                              {aItemCount || 1} item{aItemCount === 1 ? '' : 's'}
                            </p>
                            <p className="mt-1 text-xs font-semibold text-[#6b8176] dark:text-white/45">
                              {activeA.order?.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online Payment'}
                            </p>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )
                })}
              </div>
            ) : (
              <div className="rounded-[2rem] border border-white/35 bg-white/55 p-8 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5">
                <p className="text-xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                  No active delivery yet.
                </p>
                <p className="mt-3 max-w-2xl text-sm leading-7 text-[#335044] dark:text-white/60">
                  Accept a broadcast request below and it will move here as your live assignment.
                </p>
              </div>
            )}
          </div>

          <div>
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6b8176] dark:text-white/45">
                  Incoming
                </p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                  Pending Requests
                </h2>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/55 bg-white/60 px-3 py-1 text-[11px] font-semibold text-[#335044] shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-white/70">
                {totalRequests} total
              </span>
            </div>

            {loading ? (
              <div className="space-y-5">
                <AssignmentSkeleton />
                <AssignmentSkeleton />
              </div>
            ) : pendingAssignments.length ? (
              <div className="space-y-5">
                {riderLocation && closestPendingId && (
                  <div className="flex items-center gap-2 rounded-2xl border border-sky-200/50 bg-sky-500/[0.06] px-4 py-2.5 text-xs font-semibold text-sky-800 dark:border-sky-400/15 dark:text-sky-200">
                    <Navigation className="h-3.5 w-3.5" />
                    Sorted by proximity — closest assignment first
                  </div>
                )}
                {pendingAssignments.map((assignment) => (
                  <AssignmentCard
                    key={assignment._id}
                    assignment={{
                      _id: assignment._id,
                      status: assignment.status,
                      canAccept: assignment.canAccept,
                      createdAt: assignment.createdAt,
                      order: {
                        _id: assignment.order?._id ?? assignment._id,
                        totalAmount: assignment.order?.totalAmount,
                        paymentMethod: assignment.order?.paymentMethod,
                        items: assignment.order?.items,
                        address: assignment.order?.address,
                        user: assignment.order?.user,
                      },
                    }}
                    busyAction={busyAssignmentId === assignment._id ? busyAction : null}
                    onAccept={() => void handleAction(assignment._id, 'accept')}
                    onReject={() => void handleAction(assignment._id, 'reject')}
                    distanceKm={assignment._distanceKm}
                    isClosest={assignment._id === closestPendingId}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-[2rem] border border-white/35 bg-white/55 p-8 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5">
                <p className="text-xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                  No pending requests right now.
                </p>
                <p className="mt-3 max-w-2xl text-sm leading-7 text-[#335044] dark:text-white/60">
                  Stay online and keep location sharing active. Fresh assignments will appear here automatically when
                  stores push orders out for delivery.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

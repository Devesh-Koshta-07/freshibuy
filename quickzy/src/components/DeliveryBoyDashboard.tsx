'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Bike, MapPinned, Navigation, PackageCheck, Radio, RefreshCcw } from 'lucide-react'
import toast from 'react-hot-toast'

import DeliveryPerformance from '@/components/DeliveryPerformance'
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
  }
}

const QZ_EASE: readonly [number, number, number, number] = [0.22, 1, 0.36, 1]

const safeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const orderNumberFromId = (id: string) => {
  const tail = id.slice(-6)
  const numeric = Number.parseInt(tail, 16)
  const stable = Number.isFinite(numeric) ? numeric % 100000 : 0
  return `#QZ${String(stable).padStart(5, '0')}`
}

const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const toRad = (v: number) => (v * Math.PI) / 180
  const earthRadiusKm = 6371
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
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
      }

      if (!res.ok) {
        setCurrentAssignment(null)
        return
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

  const refreshDashboard = useCallback(async () => {
    await Promise.allSettled([fetchAssignments(), fetchCurrentAssignment()])
  }, [fetchAssignments, fetchCurrentAssignment])

  useEffect(() => {
    void refreshDashboard()
  }, [refreshDashboard])

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return

    geoWatchRef.current = navigator.geolocation.watchPosition(
      (position) => {
        if (position.coords.accuracy <= 500) {
          setRiderLocation({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          })
        }
      },
      () => {
        return
      },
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
    const handleRefresh = () => {
      void refreshDashboard()
    }

    socket.on(REALTIME_EVENTS.deliveryAssignmentsRefresh, handleRefresh)
    socket.on('connect', handleRefresh)

    return () => {
      socket.off(REALTIME_EVENTS.deliveryAssignmentsRefresh, handleRefresh)
      socket.off('connect', handleRefresh)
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

  const getDistanceKm = useCallback(
    (assignment: DeliveryAssignmentItem): number | null => {
      if (!riderLocation) return null
      const lat = assignment.order?.address?.latitude
      const lon = assignment.order?.address?.longitude
      if (typeof lat !== 'number' || typeof lon !== 'number') return null
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
      return haversineKm(riderLocation.latitude, riderLocation.longitude, lat, lon)
    },
    [riderLocation],
  )

  const activeAssignments = (() => {
    const seen = new Set<string>()
    const next: DeliveryAssignmentItem[] = []

    if (currentAssignment?._id) {
      seen.add(currentAssignment._id)
      next.push(currentAssignment)
    }

    assignments.forEach((assignment) => {
      if (assignment.status !== 'assigned' || seen.has(assignment._id)) return
      seen.add(assignment._id)
      next.push(assignment)
    })

    return next
  })()

  const activeAssignmentIds = new Set(activeAssignments.map((assignment) => assignment._id))

  const pendingAssignments = assignments
    .filter((assignment) => assignment.status === 'broadcasted' && !activeAssignmentIds.has(assignment._id))
    .map((assignment) => ({ ...assignment, _distanceKm: getDistanceKm(assignment) }))
    .sort((left, right) => {
      if (left._distanceKm === null && right._distanceKm === null) return 0
      if (left._distanceKm === null) return 1
      if (right._distanceKm === null) return -1
      return left._distanceKm - right._distanceKm
    })

  const closestPendingId =
    pendingAssignments.length > 0 && pendingAssignments[0]._distanceKm !== null ? pendingAssignments[0]._id : null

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
            Review live delivery requests, accept the rides you want, and move into your current delivery flow without
            leaving the queue.
          </p>
        </motion.header>

        <section className="mt-8 grid gap-4 md:grid-cols-3">
          <GlassStat title="Open Requests" value={String(pendingAssignments.length)} Icon={Radio} />
          <GlassStat title="Active Drops" value={String(activeAssignments.length)} Icon={PackageCheck} />
          <GlassStat title="Service Zones" value={String(cityCount || 0)} Icon={MapPinned} />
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
                {activeAssignments.map((assignment, index) => {
                  const assignmentOrderId = safeText(assignment.order?._id) || safeText(assignment._id)
                  const customerName =
                    safeText(assignment.order?.user?.name) ||
                    safeText(assignment.order?.address?.fullName) ||
                    'Freshiby Customer'
                  const address =
                    safeText(assignment.order?.address?.fullAddress) ||
                    [
                      safeText(assignment.order?.address?.city),
                      safeText(assignment.order?.address?.state),
                      safeText(assignment.order?.address?.pincode),
                    ]
                      .filter(Boolean)
                      .join(', ') ||
                    'Address unavailable'
                  const itemCount = (assignment.order?.items ?? []).reduce(
                    (total, item) => total + Math.max(1, item.quantity ?? 1),
                    0,
                  )
                  const distance = getDistanceKm(assignment)

                  return (
                    <motion.div
                      key={assignment._id}
                      initial={{ opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: reduceMotion ? 0 : 0.42, delay: index * 0.08, ease: QZ_EASE }}
                      className="relative overflow-hidden rounded-[2rem] border border-white/35 bg-white/55 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-7"
                    >
                      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.16),transparent_30%),radial-gradient(circle_at_bottom_left,rgba(163,230,53,0.08),transparent_28%)] opacity-90" />

                      <div className="relative">
                        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                          <div className="max-w-2xl">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-emerald-700/85 dark:text-emerald-300/80">
                              Active Delivery {activeAssignments.length > 1 ? `${index + 1} of ${activeAssignments.length}` : ''}
                            </p>
                            <h3 className="mt-3 text-3xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">
                              {assignmentOrderId ? orderNumberFromId(assignmentOrderId) : 'Active delivery'}
                            </h3>
                            {distance !== null ? (
                              <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 shadow-sm dark:border-sky-400/20 dark:text-sky-200">
                                <Navigation className="h-3 w-3" />
                                {formatDistanceShort(distance)} away
                              </span>
                            ) : null}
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
                              {customerName}
                            </p>
                          </div>

                          <div className="rounded-[1.55rem] border border-white/55 bg-white/60 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
                              Drop Address
                            </p>
                            <p className="mt-2 text-sm font-semibold leading-6 text-[#052614] dark:text-white">
                              {address}
                            </p>
                          </div>

                          <div className="rounded-[1.55rem] border border-white/55 bg-white/60 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
                              Items
                            </p>
                            <p className="mt-2 text-lg font-bold tracking-[-0.02em] text-[#052614] dark:text-white">
                              {itemCount || 1} item{itemCount === 1 ? '' : 's'}
                            </p>
                            <p className="mt-1 text-xs font-semibold text-[#6b8176] dark:text-white/45">
                              {assignment.order?.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online Payment'}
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
                {assignments.length} total
              </span>
            </div>

            {loading ? (
              <div className="space-y-5">
                <AssignmentSkeleton />
                <AssignmentSkeleton />
              </div>
            ) : pendingAssignments.length ? (
              <div className="space-y-5">
                {riderLocation && closestPendingId ? (
                  <div className="flex items-center gap-2 rounded-2xl border border-sky-200/50 bg-sky-500/[0.06] px-4 py-2.5 text-xs font-semibold text-sky-800 dark:border-sky-400/15 dark:text-sky-200">
                    <Navigation className="h-3.5 w-3.5" />
                    Sorted by proximity — closest assignment first
                  </div>
                ) : null}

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

        {/* Performance Bonuses */}
        <section className="mt-10">
          <DeliveryPerformance />
        </section>
      </div>
    </div>
  )
}

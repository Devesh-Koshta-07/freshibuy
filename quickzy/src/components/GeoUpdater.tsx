'use client'

import { useEffect } from 'react'

import { getSocket, isSocketServerLikelyReachableFromCurrentPage } from '@/lib/socket'
import type { Role } from '@/lib/rbac'

const MAX_LOCATION_ACCURACY_METERS = 350
const DELIVERY_MIN_LOCATION_EMIT_INTERVAL_MS = 1200
const DEFAULT_MIN_LOCATION_EMIT_INTERVAL_MS = 5000
const DELIVERY_MIN_MOVEMENT_METERS = 3
const DEFAULT_MIN_MOVEMENT_METERS = 12

const haversineMeters = (from: { latitude: number; longitude: number }, to: { latitude: number; longitude: number }) => {
  const toRad = (value: number) => (value * Math.PI) / 180
  const earthRadiusMeters = 6371000
  const dLat = toRad(to.latitude - from.latitude)
  const dLon = toRad(to.longitude - from.longitude)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.latitude)) * Math.cos(toRad(to.latitude)) * Math.sin(dLon / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return earthRadiusMeters * c
}

function GeoUpdater({ userId, role }: { userId: string; role?: Role }) {
  useEffect(() => {
    if (!userId || !isSocketServerLikelyReachableFromCurrentPage()) return

    const socket = getSocket()
    const emitIdentity = () => {
      socket.emit('identity', { userId, role })
    }

    if (socket.connected) {
      emitIdentity()
    }

    socket.on('connect', emitIdentity)
    return () => {
      socket.off('connect', emitIdentity)
    }
  }, [role, userId])

  useEffect(() => {
    if (!userId || typeof navigator === 'undefined' || !navigator.geolocation) return

    const socket = getSocket()
    const canUseSocketTransport = isSocketServerLikelyReachableFromCurrentPage()
    const minLocationEmitIntervalMs =
      role === 'deliveryboy' ? DELIVERY_MIN_LOCATION_EMIT_INTERVAL_MS : DEFAULT_MIN_LOCATION_EMIT_INTERVAL_MS
    const minMovementMeters = role === 'deliveryboy' ? DELIVERY_MIN_MOVEMENT_METERS : DEFAULT_MIN_MOVEMENT_METERS

    let lastSentAt = 0
    let lastSentLocation: { latitude: number; longitude: number } | null = null
    let inFlightFallback = false

    const sendHttpFallback = async ({
      latitude,
      longitude,
      accuracyMeters,
      recordedAt,
    }: {
      latitude: number
      longitude: number
      accuracyMeters: number | null
      recordedAt: string
    }) => {
      if (inFlightFallback) return

      inFlightFallback = true
      try {
        await fetch('/api/socket/update-location', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            userId,
            location: {
              type: 'Point',
              coordinates: [longitude, latitude],
            },
            accuracyMeters,
            recordedAt,
          }),
        })
      } catch (error) {
        if (process.env.NODE_ENV !== 'production') {
          console.warn('[geo-updater] HTTP fallback failed', error)
        }
      } finally {
        inFlightFallback = false
      }
    }

    const watcher = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude
        const lon = pos.coords.longitude
        const accuracyMeters = Number(pos.coords.accuracy)
        const nextLocation = { latitude: lat, longitude: lon }
        const now = Date.now()

        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return
        if (Math.abs(lat) < 0.000001 && Math.abs(lon) < 0.000001) return
        if (Number.isFinite(accuracyMeters) && accuracyMeters > MAX_LOCATION_ACCURACY_METERS) return

        if (
          lastSentLocation &&
          now - lastSentAt < minLocationEmitIntervalMs &&
          haversineMeters(lastSentLocation, nextLocation) < minMovementMeters
        ) {
          return
        }

        lastSentLocation = nextLocation
        lastSentAt = now

        const payload = {
          userId,
          latitude: lat,
          longitude: lon,
          accuracyMeters: Number.isFinite(accuracyMeters) ? accuracyMeters : null,
          recordedAt: new Date(typeof pos.timestamp === 'number' ? pos.timestamp : now).toISOString(),
        }

        if (canUseSocketTransport && socket.connected) {
          socket.emit('update-location', payload)
          return
        }

        void sendHttpFallback(payload)
      },
      (err) => {
        console.log(err)
      },
      { enableHighAccuracy: true, maximumAge: role === 'deliveryboy' ? 500 : 0, timeout: 10000 },
    )

    return () => navigator.geolocation.clearWatch(watcher)
  }, [role, userId])

  return null
}

export default GeoUpdater

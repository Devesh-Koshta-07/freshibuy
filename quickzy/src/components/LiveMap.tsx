'use client'

import React, { useEffect, useState } from 'react'
import L from 'leaflet'
import type { LatLngBoundsExpression, LatLngExpression } from 'leaflet'
import { LocateFixed, MapPinned, Navigation, Route } from 'lucide-react'
import { MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, ZoomControl, useMap } from 'react-leaflet'

export interface LiveMapLocation {
  latitude: number
  longitude: number
}

const hasRenderableLocation = (value: { latitude?: number; longitude?: number } | null | undefined) =>
  typeof value?.latitude === 'number' &&
  Number.isFinite(value.latitude) &&
  typeof value?.longitude === 'number' &&
  Number.isFinite(value.longitude) &&
  !(Math.abs(value.latitude) < 0.000001 && Math.abs(value.longitude) < 0.000001)

function ThemeWatcher({ onChange }: { onChange: (isDark: boolean) => void }) {
  useEffect(() => {
    const root = document.documentElement
    const readTheme = () => onChange(root.classList.contains('dark'))
    readTheme()

    const observer = new MutationObserver(readTheme)
    observer.observe(root, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [onChange])

  return null
}

function MapViewport({
  deliveryBoyLocation,
  routeStops,
  routePath,
  recenterTick,
}: {
  deliveryBoyLocation: LiveMapLocation | null
  routeStops: LiveMapLocation[]
  routePath: LiveMapLocation[]
  recenterTick: number
}) {
  const map = useMap()

  useEffect(() => {
    const points = [
      ...(deliveryBoyLocation ? [deliveryBoyLocation] : []),
      ...routePath,
      ...routeStops,
    ]

    if (points.length > 1) {
      const bounds: LatLngBoundsExpression = points.map((point) => [point.latitude, point.longitude])
      map.fitBounds(bounds, { padding: [54, 54], animate: true })
      return
    }

    const focus = points[0] ?? null
    if (!focus) return

    map.setView([focus.latitude, focus.longitude], 15, { animate: true })
  }, [deliveryBoyLocation, map, recenterTick, routePath, routeStops])

  return null
}

const createPinIcon = (variant: 'delivery' | 'customer') =>
  variant === 'delivery'
    ? L.divIcon({
        className: 'qz-live-map-pin-icon qz-live-map-pin-icon--delivery',
        html: `
          <div class="qz-live-map-rider-marker" title="DeliveryBoy">
            <div class="qz-live-map-rider-marker__glow"></div>
            <div class="qz-live-map-rider-marker__body">
              <svg
                class="qz-live-map-rider-marker__svg"
                viewBox="0 0 80 80"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <circle cx="25" cy="56" r="9.5" stroke="rgba(255,255,255,0.92)" stroke-width="3.5" />
                <circle cx="56" cy="56" r="9.5" stroke="rgba(255,255,255,0.92)" stroke-width="3.5" />
                <path
                  d="M26 56L36 40H49L56 56"
                  stroke="rgba(255,255,255,0.92)"
                  stroke-width="3.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
                <path
                  d="M38 39L30 31"
                  stroke="rgba(255,255,255,0.92)"
                  stroke-width="3.5"
                  stroke-linecap="round"
                />
                <path
                  d="M48 40L58 35L63 41"
                  stroke="rgba(255,255,255,0.92)"
                  stroke-width="3.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
                <path
                  d="M42 27L37 34L45 39L51 31"
                  fill="#f59e0b"
                  stroke="rgba(255,255,255,0.88)"
                  stroke-width="2"
                  stroke-linejoin="round"
                />
                <circle cx="44" cy="20" r="5.5" fill="#fde68a" stroke="rgba(255,255,255,0.9)" stroke-width="2" />
                <path
                  d="M42 25L36 34L45 40L52 31"
                  stroke="rgba(255,255,255,0.92)"
                  stroke-width="3.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
                <path
                  d="M40 41L31 50"
                  stroke="rgba(255,255,255,0.92)"
                  stroke-width="3.5"
                  stroke-linecap="round"
                />
              </svg>
            </div>
          </div>
        `,
        iconSize: [60, 60],
        iconAnchor: [30, 46],
        popupAnchor: [0, -36],
        tooltipAnchor: [0, -34],
      })
    : L.divIcon({
        className: 'qz-live-map-pin-icon qz-live-map-pin-icon--customer',
        html: `
          <div class="qz-live-map-pin qz-live-map-pin--customer">
            <div class="qz-live-map-pin__glow"></div>
            <div class="qz-live-map-pin__body">
              <div class="qz-live-map-pin__dot"></div>
            </div>
          </div>
        `,
        iconSize: [48, 48],
        iconAnchor: [24, 42],
      })

const deliveryPinIcon = createPinIcon('delivery')
const customerPinIcon = createPinIcon('customer')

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
  if (kilometers < 1) return `${Math.max(50, Math.round(kilometers * 1000))} m apart`
  return `${kilometers.toFixed(kilometers >= 10 ? 0 : 1)} km apart`
}

export default function LiveMap({
  userLocation,
  deliveryBoyLocation,
  routeStops = [],
  routePath = [],
}: {
  userLocation?: LiveMapLocation | null
  deliveryBoyLocation?: LiveMapLocation | null
  routeStops?: Array<LiveMapLocation | null | undefined>
  routePath?: Array<LiveMapLocation | null | undefined>
}) {
  const [isDark, setIsDark] = useState(false)
  const [recenterTick, setRecenterTick] = useState(0)

  const hasUserLocation = hasRenderableLocation(userLocation)
  const hasDeliveryLocation = hasRenderableLocation(deliveryBoyLocation)

  const safeUserLocation = hasUserLocation ? (userLocation as LiveMapLocation) : null
  const safeDeliveryLocation = hasDeliveryLocation ? (deliveryBoyLocation as LiveMapLocation) : null
  const safeRouteStops = (Array.isArray(routeStops) ? routeStops : [])
    .filter(
      (stop): stop is LiveMapLocation =>
        hasRenderableLocation(stop),
    )
    .filter((stop, index, list) => {
      if (index === 0) return true
      const previous = list[index - 1]
      return previous.latitude !== stop.latitude || previous.longitude !== stop.longitude
    })
  const safeRoutePath = (Array.isArray(routePath) ? routePath : [])
    .filter(
      (point): point is LiveMapLocation =>
        hasRenderableLocation(point),
    )
    .filter((point, index, list) => {
      if (index === 0) return true
      const previous = list[index - 1]
      return previous.latitude !== point.latitude || previous.longitude !== point.longitude
    })
  const orderedRouteStops = safeRouteStops.length ? safeRouteStops : safeUserLocation ? [safeUserLocation] : []
  const leadRouteStop = orderedRouteStops[0] ?? safeUserLocation
  const fallbackCenter = safeDeliveryLocation ?? safeRoutePath[0] ?? leadRouteStop ?? { latitude: 20.5937, longitude: 78.9629 }
  const center = [fallbackCenter.latitude, fallbackCenter.longitude] as LatLngExpression
  const isWaitingForRoadRoute = Boolean(safeDeliveryLocation && orderedRouteStops.length && safeRoutePath.length < 2)
  const renderedConnectionPath =
    safeRoutePath.length >= 2
      ? safeRoutePath.map((point) => [point.latitude, point.longitude] as LatLngExpression)
      : null

  const tileUrl = isDark
    ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
    : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png'

  const tileAttribution =
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'

  return (
    <section className="group relative overflow-hidden rounded-[1.95rem] border border-white/35 bg-white/55 p-4 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-5">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.16),transparent_30%),radial-gradient(circle_at_bottom_left,rgba(163,230,53,0.08),transparent_28%)] opacity-90" />

      <div className="relative flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-emerald-700/85 dark:text-emerald-300/80">
              Freshiby Dispatch
            </p>
            <h2 className="mt-2 text-xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white sm:text-2xl">
              Live Delivery Map
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-7 text-[#335044] dark:text-white/60">
              Track the rider against the delivery queue with the same live operations feel used across the rest of
              Freshiby.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 sm:max-w-[340px] sm:justify-end">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-800 shadow-sm backdrop-blur dark:border-emerald-400/20 dark:text-emerald-200">
              <Navigation className="h-3.5 w-3.5" />
              {safeDeliveryLocation ? 'Rider live' : 'Waiting for rider location'}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/55 bg-white/60 px-3 py-1 text-[11px] font-semibold text-[#335044] shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-white/70">
              <Route className="h-3.5 w-3.5" />
              {formatDistance(safeDeliveryLocation, leadRouteStop ?? null)}
            </span>
          </div>
        </div>

        <div className="grid gap-3 min-[480px]:grid-cols-2">
          <div className="rounded-[1.55rem] border border-white/55 bg-white/60 px-4 py-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 min-[480px]:min-h-[112px]">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-2xl border border-emerald-200 bg-emerald-500/10 text-emerald-700 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
                <LocateFixed className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
                  {orderedRouteStops.length > 1 ? 'Next Stop' : 'Customer Pin'}
                </p>
                <p className="mt-1 text-sm font-semibold text-[#052614] dark:text-white">
                  {leadRouteStop ? (orderedRouteStops.length > 1 ? 'Queue lead locked' : 'Destination locked') : 'No destination yet'}
                </p>
                <p className="mt-1 text-xs text-[#335044] dark:text-white/60">
                  {leadRouteStop
                    ? `${leadRouteStop.latitude.toFixed(5)}, ${leadRouteStop.longitude.toFixed(5)}`
                    : 'Waiting for address coordinates'}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-[1.55rem] border border-white/55 bg-white/60 px-4 py-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 min-[480px]:min-h-[112px]">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-2xl border border-emerald-200 bg-emerald-500/10 text-emerald-700 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
                <MapPinned className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
                  Rider Pin
                </p>
                <p className="mt-1 text-sm font-semibold text-[#052614] dark:text-white">
                  {safeDeliveryLocation ? 'Location streaming' : 'No live rider feed'}
                </p>
                <p className="mt-1 text-xs text-[#335044] dark:text-white/60">
                  {safeDeliveryLocation
                    ? `${safeDeliveryLocation.latitude.toFixed(5)}, ${safeDeliveryLocation.longitude.toFixed(5)}`
                    : 'Ask the rider to enable location access'}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-[1.85rem] border border-white/55 bg-white/50 shadow-[0_20px_60px_-40px_rgba(7,26,19,0.45)] backdrop-blur dark:border-white/10 dark:bg-white/5">
          <ThemeWatcher onChange={setIsDark} />

          <MapContainer
            center={center}
            zoom={14}
            zoomControl={false}
            attributionControl={false}
            scrollWheelZoom
            className="qz-live-map h-[440px] w-full"
          >
            <TileLayer url={tileUrl} subdomains="abcd" attribution={tileAttribution} />
            <ZoomControl position="topright" />
            <MapViewport
              deliveryBoyLocation={safeDeliveryLocation}
              routeStops={orderedRouteStops}
              routePath={safeRoutePath}
              recenterTick={recenterTick}
            />

            {renderedConnectionPath ? (
              <>
                <Polyline
                  positions={renderedConnectionPath}
                  pathOptions={{
                    color: isDark ? 'rgba(16, 185, 129, 0.22)' : 'rgba(16, 185, 129, 0.16)',
                    weight: 14,
                    opacity: 1,
                    lineCap: 'round',
                    lineJoin: 'round',
                  }}
                />
                <Polyline
                  positions={renderedConnectionPath}
                  pathOptions={{
                    color: isDark ? '#6ee7b7' : '#059669',
                    weight: 5,
                    opacity: 0.95,
                    lineCap: 'round',
                    lineJoin: 'round',
                    dashArray: '14 12',
                  }}
                />
              </>
            ) : null}

            {orderedRouteStops.map((stop, index) => (
              <Marker
                key={`${stop.latitude}-${stop.longitude}-${index}`}
                position={[stop.latitude, stop.longitude] as LatLngExpression}
                icon={customerPinIcon}
              >
                <Tooltip direction="top" offset={[0, -24]} opacity={1}>
                  {index === 0 ? 'Next stop' : `Stop ${index + 1}`}
                </Tooltip>
              </Marker>
            ))}

            {safeDeliveryLocation ? (
              <Marker
                position={[safeDeliveryLocation.latitude, safeDeliveryLocation.longitude] as LatLngExpression}
                icon={deliveryPinIcon}
              >
                <Tooltip direction="top" offset={[0, -24]} opacity={1}>
                  DeliveryBoy
                </Tooltip>
                <Popup closeButton={false} offset={[0, -28]} autoPan={false}>
                  DeliveryBoy
                </Popup>
              </Marker>
            ) : null}
          </MapContainer>

          {isWaitingForRoadRoute ? (
            <div className="pointer-events-none absolute left-1/2 top-3 z-[500] -translate-x-1/2 rounded-full border border-white/70 bg-white/75 px-3 py-1 text-[10px] font-semibold text-[#335044] shadow-sm backdrop-blur dark:border-white/15 dark:bg-white/10 dark:text-white/75">
              Finding live road route...
            </div>
          ) : null}

          {!orderedRouteStops.length && !safeDeliveryLocation ? (
            <div className="pointer-events-none absolute inset-0 z-[500] grid place-items-center bg-[linear-gradient(180deg,rgba(246,249,247,0.76),rgba(246,249,247,0.92))] dark:bg-[linear-gradient(180deg,rgba(11,17,16,0.66),rgba(11,17,16,0.9))]">
              <div className="rounded-[1.7rem] border border-white/55 bg-white/70 px-6 py-5 text-center shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/10">
                <p className="text-sm font-semibold text-[#052614] dark:text-white">Map will come alive once tracking starts.</p>
                <p className="mt-2 max-w-sm text-xs leading-6 text-[#335044] dark:text-white/60">
                  We need either the destination coordinates or the rider&apos;s live location to draw the route panel.
                </p>
              </div>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setRecenterTick((tick) => tick + 1)}
            disabled={!orderedRouteStops.length && !safeDeliveryLocation}
            aria-label="Recenter map"
            className="absolute bottom-3 right-3 z-[500] inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/70 bg-white/75 text-[#052614] shadow-[0_20px_36px_-20px_rgba(7,26,19,0.55)] backdrop-blur transition hover:-translate-y-0.5 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
          >
            <LocateFixed className="h-5 w-5" />
          </button>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[400] h-24 bg-gradient-to-t from-[#02130b]/45 via-[#02130b]/12 to-transparent dark:from-black/50 dark:via-black/15" />
          <div className="pointer-events-none absolute bottom-3 left-3 z-[500] rounded-full border border-white/70 bg-white/70 px-3 py-1 text-[10px] font-semibold text-[#335044] backdrop-blur dark:border-white/15 dark:bg-white/10 dark:text-white/75">
            OpenStreetMap / CARTO
          </div>
        </div>
      </div>

      <style jsx global>{`
        .qz-live-map .leaflet-container {
          background: transparent;
          font-family: inherit;
        }
        .qz-live-map .leaflet-bar {
          border: 1px solid rgba(255, 255, 255, 0.72);
          background: rgba(255, 255, 255, 0.62);
          backdrop-filter: blur(16px);
          box-shadow: 0 18px 36px -26px rgba(7, 26, 19, 0.38);
          border-radius: 16px;
          overflow: hidden;
        }
        .dark .qz-live-map .leaflet-bar {
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(255, 255, 255, 0.12);
          box-shadow: 0 24px 54px -40px rgba(0, 0, 0, 0.82);
        }
        .qz-live-map .leaflet-bar a {
          width: 40px;
          height: 40px;
          line-height: 40px;
          border: 0;
          background: transparent;
          color: rgba(5, 38, 20, 0.88);
        }
        .dark .qz-live-map .leaflet-bar a {
          color: rgba(255, 255, 255, 0.9);
        }
        .qz-live-map .leaflet-bar a:hover {
          background: rgba(236, 253, 245, 0.88);
        }
        .dark .qz-live-map .leaflet-bar a:hover {
          background: rgba(255, 255, 255, 0.16);
        }
        .qz-live-map .leaflet-control-zoom-in {
          border-bottom: 1px solid rgba(0, 0, 0, 0.06);
        }
        .dark .qz-live-map .leaflet-control-zoom-in {
          border-bottom: 1px solid rgba(255, 255, 255, 0.12);
        }
        .qz-live-map .leaflet-tooltip {
          border: 1px solid rgba(255, 255, 255, 0.72);
          background: rgba(255, 255, 255, 0.82);
          color: #052614;
          border-radius: 999px;
          padding: 7px 12px;
          box-shadow: 0 18px 38px -28px rgba(7, 26, 19, 0.35);
          font-weight: 700;
          letter-spacing: 0.01em;
        }
        .dark .qz-live-map .leaflet-tooltip {
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(11, 17, 16, 0.88);
          color: rgba(255, 255, 255, 0.94);
        }
        .qz-live-map .leaflet-tooltip-top:before {
          border-top-color: rgba(255, 255, 255, 0.82);
        }
        .dark .qz-live-map .leaflet-tooltip-top:before {
          border-top-color: rgba(11, 17, 16, 0.88);
        }
        .qz-live-map-pin-icon {
          background: transparent;
          border: 0;
        }
        .qz-live-map-pin {
          position: relative;
          width: 48px;
          height: 48px;
        }
        .qz-live-map-pin__glow {
          position: absolute;
          left: 50%;
          top: 66%;
          width: 38px;
          height: 20px;
          transform: translate(-50%, -50%);
          filter: blur(9px);
        }
        .qz-live-map-pin--delivery .qz-live-map-pin__glow {
          background: radial-gradient(ellipse at center, rgba(16, 185, 129, 0.48), transparent 70%);
        }
        .qz-live-map-pin--customer .qz-live-map-pin__glow {
          background: radial-gradient(ellipse at center, rgba(245, 158, 11, 0.45), transparent 70%);
        }
        .qz-live-map-rider-marker {
          position: relative;
          width: 60px;
          height: 60px;
        }
        .qz-live-map-rider-marker__glow {
          position: absolute;
          left: 50%;
          top: 72%;
          width: 44px;
          height: 22px;
          transform: translate(-50%, -50%);
          filter: blur(10px);
          background: radial-gradient(ellipse at center, rgba(16, 185, 129, 0.52), transparent 72%);
        }
        .qz-live-map-rider-marker__body {
          position: absolute;
          left: 50%;
          top: 50%;
          width: 56px;
          height: 56px;
          transform: translate(-50%, -56%);
          border-radius: 22px;
          border: 1px solid rgba(255, 255, 255, 0.78);
          background:
            linear-gradient(180deg, rgba(16, 185, 129, 0.92), rgba(5, 150, 105, 0.9)),
            linear-gradient(180deg, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0.02));
          box-shadow:
            0 20px 42px -28px rgba(7, 26, 19, 0.48),
            inset 0 1px 0 rgba(255, 255, 255, 0.24);
          display: grid;
          place-items: center;
          backdrop-filter: blur(16px);
        }
        .dark .qz-live-map-rider-marker__body {
          border: 1px solid rgba(255, 255, 255, 0.24);
          background:
            linear-gradient(180deg, rgba(16, 185, 129, 0.86), rgba(5, 150, 105, 0.82)),
            linear-gradient(180deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.04));
          box-shadow:
            0 24px 50px -34px rgba(0, 0, 0, 0.8),
            inset 0 1px 0 rgba(255, 255, 255, 0.16);
        }
        .qz-live-map-rider-marker__svg {
          width: 44px;
          height: 44px;
          overflow: visible;
          filter: drop-shadow(0 10px 18px rgba(5, 150, 105, 0.28));
        }
        .qz-live-map-pin__body {
          position: absolute;
          left: 50%;
          top: 50%;
          width: 42px;
          height: 42px;
          transform: translate(-50%, -58%);
          border-radius: 18px;
          border: 1px solid rgba(255, 255, 255, 0.76);
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.88), rgba(255, 255, 255, 0.58));
          box-shadow: 0 18px 38px -28px rgba(7, 26, 19, 0.42);
          display: grid;
          place-items: center;
          backdrop-filter: blur(16px);
        }
        .dark .qz-live-map-pin__body {
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.22), rgba(255, 255, 255, 0.1));
          box-shadow: 0 24px 48px -36px rgba(0, 0, 0, 0.86);
        }
        .qz-live-map-pin__dot {
          width: 12px;
          height: 12px;
          border-radius: 999px;
        }
        .qz-live-map-pin--delivery .qz-live-map-pin__dot {
          background: linear-gradient(135deg, #10b981, #84cc16);
          box-shadow: 0 10px 18px -10px rgba(16, 185, 129, 0.85);
        }
        .qz-live-map-pin--customer .qz-live-map-pin__dot {
          background: linear-gradient(135deg, #f59e0b, #fb7185);
          box-shadow: 0 10px 18px -10px rgba(245, 158, 11, 0.85);
        }
        .qz-live-map .leaflet-popup-content-wrapper {
          border: 1px solid rgba(255, 255, 255, 0.72);
          background: rgba(255, 255, 255, 0.86);
          color: #052614;
          border-radius: 999px;
          box-shadow: 0 18px 38px -28px rgba(7, 26, 19, 0.35);
          padding: 0;
        }
        .dark .qz-live-map .leaflet-popup-content-wrapper {
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: rgba(11, 17, 16, 0.9);
          color: rgba(255, 255, 255, 0.94);
        }
        .qz-live-map .leaflet-popup-content {
          margin: 8px 14px;
          font-weight: 700;
          letter-spacing: 0.01em;
        }
        .qz-live-map .leaflet-popup-tip {
          background: rgba(255, 255, 255, 0.86);
        }
        .dark .qz-live-map .leaflet-popup-tip {
          background: rgba(11, 17, 16, 0.9);
        }
      `}</style>
    </section>
  )
}

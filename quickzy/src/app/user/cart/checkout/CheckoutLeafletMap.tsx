'use client'

import React, { useEffect, useMemo, useState } from 'react'
import L from 'leaflet'
import type { LatLngExpression } from 'leaflet'
import { MapContainer, Marker, TileLayer, ZoomControl, useMap, useMapEvents } from 'react-leaflet'

export type CheckoutMapLocation = { lat: number; lng: number }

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

function MapController({
  center,
  zoom,
  reduceMotion,
}: {
  center: LatLngExpression
  zoom: number
  reduceMotion: boolean
}) {
  const map = useMap()

  useEffect(() => {
    map.setView(center, zoom, { animate: !reduceMotion })
  }, [center, zoom, map, reduceMotion])

  return null
}

function MapEvents({
  onSelect,
  onZoomChange,
}: {
  onSelect: (next: CheckoutMapLocation) => void
  onZoomChange: (zoom: number) => void
}) {
  useMapEvents({
    click(event) {
      onSelect({ lat: event.latlng.lat, lng: event.latlng.lng })
    },
    zoomend(event) {
      onZoomChange(event.target.getZoom())
    },
  })

  return null
}

export default function CheckoutLeafletMap({
  value,
  onChange,
  zoom,
  onZoomChange,
  reduceMotion,
}: {
  value: CheckoutMapLocation
  onChange: (next: CheckoutMapLocation) => void
  zoom: number
  onZoomChange: (zoom: number) => void
  reduceMotion: boolean
}) {
  const [isDark, setIsDark] = useState(false)

  const center = useMemo(() => [value.lat, value.lng] as LatLngExpression, [value.lat, value.lng])

  const tileUrl = isDark
    ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
    : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png'

  const tileAttribution =
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'

  const pinIcon = useMemo(
    () =>
      L.divIcon({
        className: 'qz-leaflet-pin-icon',
        html: `
          <div class="qz-leaflet-pin">
            <div class="qz-leaflet-pin__glow"></div>
            <div class="qz-leaflet-pin__body">
              <div class="qz-leaflet-pin__dot"></div>
            </div>
          </div>
        `,
        iconSize: [44, 44],
        iconAnchor: [22, 40],
      }),
    [],
  )

  return (
    <div className="qz-leaflet relative h-[280px] w-full overflow-hidden rounded-2xl border border-black/5 bg-white/55 shadow-sm dark:border-white/20 dark:bg-white/10 dark:shadow-[0_28px_70px_-52px_rgba(0,0,0,0.7)]">
      <ThemeWatcher onChange={setIsDark} />

      <MapContainer
        center={center}
        zoom={zoom}
        zoomControl={false}
        attributionControl={false}
        scrollWheelZoom
        className="h-full w-full"
      >
        <TileLayer url={tileUrl} subdomains="abcd" attribution={tileAttribution} />
        <ZoomControl position="topright" />
        <Marker
          position={center}
          draggable
          icon={pinIcon}
          eventHandlers={{
            dragend: (event) => {
              const marker = event.target as L.Marker
              const next = marker.getLatLng()
              onChange({ lat: next.lat, lng: next.lng })
            },
          }}
        />
        <MapController center={center} zoom={zoom} reduceMotion={reduceMotion} />
        <MapEvents onSelect={onChange} onZoomChange={onZoomChange} />
      </MapContainer>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-t from-black/25 to-transparent opacity-70 dark:opacity-85" />
      <div className="pointer-events-none absolute bottom-2 left-3 z-20 rounded-full border border-white/70 bg-white/65 px-3 py-1 text-[10px] font-semibold text-[#6b4a2b] backdrop-blur dark:border-white/25 dark:bg-white/10 dark:text-white/80">
        © OpenStreetMap · © CARTO
      </div>

      <style jsx global>{`
        .qz-leaflet .leaflet-container {
          background: transparent;
          font-family: inherit;
        }
        .qz-leaflet .leaflet-control-zoom {
          border: 0;
        }
        .qz-leaflet .leaflet-bar {
          border: 1px solid rgba(255, 255, 255, 0.7);
          background: rgba(255, 255, 255, 0.55);
          backdrop-filter: blur(16px);
          box-shadow: 0 14px 30px -22px rgba(10, 7, 3, 0.35);
          border-radius: 14px;
          overflow: hidden;
        }
        .dark .qz-leaflet .leaflet-bar {
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(255, 255, 255, 0.12);
          box-shadow: 0 22px 50px -40px rgba(0, 0, 0, 0.85);
        }
        .qz-leaflet .leaflet-bar a {
          width: 40px;
          height: 40px;
          line-height: 40px;
          color: rgba(27, 18, 8, 0.82);
          background: transparent;
          border: 0;
        }
        .dark .qz-leaflet .leaflet-bar a {
          color: rgba(255, 255, 255, 0.9);
        }
        .qz-leaflet .leaflet-bar a:hover {
          background: rgba(255, 255, 255, 0.75);
        }
        .dark .qz-leaflet .leaflet-bar a:hover {
          background: rgba(255, 255, 255, 0.18);
        }
        .qz-leaflet .leaflet-control-zoom-in {
          border-bottom: 1px solid rgba(0, 0, 0, 0.06);
        }
        .dark .qz-leaflet .leaflet-control-zoom-in {
          border-bottom: 1px solid rgba(255, 255, 255, 0.14);
        }
        .qz-leaflet-pin-icon {
          background: transparent;
          border: 0;
        }
        .qz-leaflet-pin {
          position: relative;
          width: 44px;
          height: 44px;
        }
        .qz-leaflet-pin__glow {
          position: absolute;
          left: 50%;
          top: 62%;
          width: 38px;
          height: 20px;
          transform: translate(-50%, -50%);
          background: radial-gradient(ellipse at center, rgba(255, 159, 46, 0.55), transparent 70%);
          filter: blur(8px);
        }
        .qz-leaflet-pin__body {
          position: absolute;
          left: 50%;
          top: 50%;
          width: 40px;
          height: 40px;
          transform: translate(-50%, -55%);
          border-radius: 16px;
          border: 1px solid rgba(255, 255, 255, 0.7);
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.82), rgba(255, 255, 255, 0.55));
          box-shadow:
            0 18px 38px -28px rgba(10, 7, 3, 0.35),
            0 0 0 1px rgba(255, 159, 46, 0.18);
          display: grid;
          place-items: center;
          backdrop-filter: blur(16px);
        }
        .dark .qz-leaflet-pin__body {
          border: 1px solid rgba(255, 255, 255, 0.3);
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.26), rgba(255, 255, 255, 0.1));
          box-shadow:
            0 24px 50px -38px rgba(0, 0, 0, 0.85),
            0 0 0 1px rgba(255, 179, 71, 0.3);
        }
        .qz-leaflet-pin__dot {
          width: 12px;
          height: 12px;
          border-radius: 999px;
          background: linear-gradient(135deg, #ff7a00, #ffb347);
          box-shadow: 0 10px 18px -10px rgba(255, 122, 0, 0.85);
        }
      `}</style>
    </div>
  )
}

'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, ChevronDown, Clock, Loader2, MapPin, Navigation, Search, X } from 'lucide-react'
import {
  buildShortLocationLabel,
  formatEtaArrivalLabel,
  persistStoredLocation,
  readStoredLocation,
  type StoredDeliveryLocation,
} from '@/lib/locationStorage'

const DEFAULT_ETA_MINUTES = 8
const LOCATION_SEARCH_DEBOUNCE_MS = 280

type LocationData = StoredDeliveryLocation

interface GeoLookupResponse {
  query?: string
  locationLabel?: string
  locality?: string | null
  city?: string | null
  state?: string | null
  district?: string | null
  postcode?: string | null
  pincode?: string | null
  lat?: number | null
  lng?: number | null
  message?: string
}

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

const getLocationErrorMessage = (error: GeolocationPositionError) => {
  if (error.code === error.PERMISSION_DENIED) {
    return 'Location access was blocked. Please allow it in your browser settings.'
  }

  if (error.code === error.POSITION_UNAVAILABLE) {
    return 'Your location could not be detected right now.'
  }

  if (error.code === error.TIMEOUT) {
    return 'Location detection took too long. Please try again.'
  }

  return 'Could not detect your current location.'
}

export default function LocationSelector({
  onOpenChange,
}: {
  onOpenChange?: (isOpen: boolean) => void
}) {
  const [location, setLocation] = useState<LocationData | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [searchLoading, setSearchLoading] = useState(false)
  const [etaMinutes, setEtaMinutes] = useState<number | null>(null)
  const [manualQuery, setManualQuery] = useState('')
  const [manualResult, setManualResult] = useState<GeoLookupResponse | null>(null)
  const [manualError, setManualError] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [portalMounted, setPortalMounted] = useState(false)
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number } | null>(null)

  useEffect(() => {
    setPortalMounted(true)
  }, [])

  useEffect(() => {
    const saved = readStoredLocation()
    if (saved.location) {
      setLocation(saved.location)
      setEtaMinutes(saved.etaMinutes || DEFAULT_ETA_MINUTES)
    }
  }, [])

  useEffect(() => {
    if (!isOpen) {
      setDropdownPos(null)
      return
    }

    const updatePos = () => {
      const el = containerRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const dropWidth = Math.min(420, window.innerWidth - 24)
      const leftPos = Math.max(12, Math.min(rect.left, window.innerWidth - dropWidth - 12))
      setDropdownPos({ top: rect.bottom + 12, left: leftPos, width: dropWidth })
    }

    updatePos()
    window.addEventListener('resize', updatePos)
    window.addEventListener('scroll', updatePos, true)
    return () => {
      window.removeEventListener('resize', updatePos)
      window.removeEventListener('scroll', updatePos, true)
    }
  }, [isOpen])

  useEffect(() => {
    onOpenChange?.(isOpen)

    return () => {
      onOpenChange?.(false)
    }
  }, [isOpen, onOpenChange])

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current)
      }
    }
  }, [])

  const resolveEta = useCallback(async (lat: number, lon: number) => {
    try {
      const etaResponse = await fetch(`/api/stores/nearest-eta?lat=${lat}&lon=${lon}`)
      if (!etaResponse.ok) return DEFAULT_ETA_MINUTES

      const etaData = (await etaResponse.json()) as { etaMinutes?: number }
      return isFiniteNumber(etaData.etaMinutes) ? etaData.etaMinutes : DEFAULT_ETA_MINUTES
    } catch {
      return DEFAULT_ETA_MINUTES
    }
  }, [])

  const applyLocationSelection = useCallback((nextLocation: LocationData, eta: number) => {
    setLocation(nextLocation)
    setEtaMinutes(eta)
    setManualResult(null)
    setManualError(null)
    setManualQuery('')
    persistStoredLocation(nextLocation, eta)
    setIsOpen(false)
  }, [])

  const applyManualLookup = useCallback(
    async (result: GeoLookupResponse) => {
      if (!isFiniteNumber(result.lat) || !isFiniteNumber(result.lng)) {
        setManualError('We found the place name but could not pinpoint it on the map.')
        return
      }

      setSearchLoading(true)
      try {
        const eta = await resolveEta(result.lat, result.lng)
        applyLocationSelection(
          {
            short: buildShortLocationLabel(
              result.locationLabel,
              result.locality,
              result.city,
              result.query,
              result.pincode,
              result.postcode,
            ),
            city:
              result.city?.trim() ||
              result.locality?.trim() ||
              result.district?.trim() ||
              buildShortLocationLabel(result.locationLabel, result.query),
            state: result.state?.trim() || '',
            fullAddress:
              result.locationLabel?.trim() ||
              buildShortLocationLabel(result.locality, result.city, result.query, result.pincode, result.postcode),
            lat: result.lat,
            lon: result.lng,
            pincode: `${result.postcode ?? result.pincode ?? ''}`.trim(),
          },
          eta,
        )
      } finally {
        setSearchLoading(false)
      }
    },
    [applyLocationSelection, resolveEta],
  )

  const detectLocation = useCallback(async () => {
    if (!navigator.geolocation) {
      setManualError('Live location is not available in this browser.')
      return
    }

    setLoading(true)
    setManualError(null)

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude } = position.coords
          const response = await fetch(`/api/geocode?lat=${latitude}&lon=${longitude}`)
          const data = (await response.json().catch(() => null)) as
            | { short?: string; city?: string; pincode?: string }
            | null

          const eta = await resolveEta(latitude, longitude)
          const nextLocation: LocationData = {
            short: buildShortLocationLabel(data?.short, data?.city),
            city: data?.city?.trim() || '',
            state: '',
            fullAddress: data?.short?.trim() || data?.city?.trim() || '',
            lat: latitude,
            lon: longitude,
            pincode: data?.pincode?.trim() || '',
          }

          applyLocationSelection(nextLocation, eta)
        } catch (error) {
          console.error('Geocode error:', error)
          setManualError('We found your GPS position but could not turn it into a delivery location.')
        } finally {
          setLoading(false)
        }
      },
      (error) => {
        setManualError(getLocationErrorMessage(error))
        setLoading(false)
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }, [applyLocationSelection, resolveEta])

  const searchLocation = useCallback(async (value: string) => {
    const trimmed = value.trim()
    const isPincode = /^\d{6}$/u.test(trimmed)

    if (!trimmed) {
      setManualResult(null)
      setManualError(null)
      return
    }

    if (!isPincode && trimmed.length < 3) {
      setManualResult(null)
      setManualError(null)
      return
    }

    setSearchLoading(true)
    setManualError(null)

    try {
      const endpoint = isPincode
        ? `/api/geo/pincode?pincode=${encodeURIComponent(trimmed)}`
        : `/api/geo/search?q=${encodeURIComponent(trimmed)}`

      const response = await fetch(endpoint)
      const data = (await response.json().catch(() => null)) as GeoLookupResponse | null

      if (!response.ok || !data) {
        throw new Error(data?.message?.trim() || `Location search failed (${response.status}).`)
      }

      setManualResult(data)
    } catch (error) {
      setManualResult(null)
      setManualError(error instanceof Error ? error.message : 'Location search failed.')
    } finally {
      setSearchLoading(false)
    }
  }, [])

  const handleManualQueryChange = (value: string) => {
    setManualQuery(value)
    setManualResult(null)

    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current)
    }

    if (!value.trim()) {
      setManualError(null)
      return
    }

    searchDebounceRef.current = setTimeout(() => {
      void searchLocation(value)
    }, LOCATION_SEARCH_DEBOUNCE_MS)
  }

  const handleManualSearchSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current)
    }

    if (manualResult) {
      await applyManualLookup(manualResult)
      return
    }

    await searchLocation(manualQuery)
  }

  const focusAddressInput = useCallback(() => {
    window.setTimeout(() => {
      searchInputRef.current?.focus()
    }, 30)
  }, [])

  const openDropdown = useCallback(() => {
    setIsOpen(true)
    focusAddressInput()
  }, [focusAddressInput])

  const toggleDropdown = useCallback(() => {
    if (isOpen) {
      setIsOpen(false)
      return
    }

    openDropdown()
  }, [isOpen, openDropdown])

  useEffect(() => {
    if (!isOpen) return

    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus()
    }, 40)

    return () => {
      window.clearTimeout(focusTimer)
    }
  }, [isOpen])

  const displayAddress = location?.short || 'Set delivery location'
  const displayEta = etaMinutes ?? DEFAULT_ETA_MINUTES
  const displayArrival = formatEtaArrivalLabel(displayEta)
  const hasChosenLocation = Boolean(location?.short)

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={toggleDropdown}
        aria-expanded={isOpen}
        aria-label="Set delivery location"
        className="group relative flex max-w-[290px] items-center gap-3 overflow-hidden rounded-[22px] border border-white/12 bg-[rgba(15,26,15,0.82)] px-3.5 py-2 text-left shadow-[0_16px_32px_rgba(0,0,0,0.22)] backdrop-blur-xl transition duration-200 hover:border-white/18 hover:bg-[rgba(15,26,15,0.92)]"
      >
        <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(245,114,10,0.16),transparent_48%),linear-gradient(135deg,rgba(255,255,255,0.04),transparent_52%)] opacity-90" />
        <span className="relative z-[1] flex h-10 w-10 shrink-0 items-center justify-center rounded-[16px] bg-[rgba(245,114,10,0.2)] text-white shadow-[0_16px_30px_rgba(245,114,10,0.16)]">
          <MapPin className="h-4 w-4" />
        </span>
          <span className="relative z-[1] min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <Clock className="h-3.5 w-3.5 text-[#FBBF24]" />
              {displayArrival ? `Delivery by ${displayArrival}` : `Delivery in ${displayEta} minutes`}
            </span>
            <span className={`mt-1 block truncate text-[11px] ${hasChosenLocation ? 'text-[var(--freshiby-text-muted)]' : 'text-[var(--freshiby-text-soft)]'}`}>
              {displayAddress}
            </span>
        </span>
        <ChevronDown className={`relative z-[1] h-4 w-4 shrink-0 transition ${isOpen ? 'rotate-180 text-white' : 'text-[var(--freshiby-text-soft)] group-hover:text-white'}`} />
      </button>

      {portalMounted && createPortal(
        <AnimatePresence>
          {isOpen && dropdownPos ? (
            <>
              {/* Backdrop overlay */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setIsOpen(false)}
                className="fixed inset-0 z-[1699] bg-black/30 backdrop-blur-[2px]"
              />
              <motion.div
                ref={dropdownRef}
                initial={{ opacity: 0, y: -10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.97 }}
                transition={{ duration: 0.22 }}
                style={{
                  position: 'fixed',
                  top: dropdownPos.top,
                  left: dropdownPos.left,
                  width: dropdownPos.width,
                  zIndex: 1700,
                }}
              >
                <div className="freshiby-luxe-panel-strong overflow-hidden rounded-[28px] p-0 shadow-[0_28px_70px_-30px_rgba(15,23,20,0.22)]">
                  <div className="pointer-events-none absolute -left-10 top-0 h-28 w-28 rounded-full bg-[rgba(245,114,10,0.18)] blur-3xl" />
                  <div className="pointer-events-none absolute bottom-0 right-0 h-32 w-32 rounded-full bg-[rgba(34,197,94,0.12)] blur-3xl" />

                  <div className="relative z-[1] p-5">
                    <div className="mb-4 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-[var(--freshiby-accent-deep)]">Delivery location</p>
                        <h3 className="freshiby-display mt-2 text-xl font-medium tracking-[-0.04em] text-[var(--freshiby-primary)]">Set your drop-off point</h3>
                        <p className="mt-2 text-sm text-[var(--freshiby-text-muted)]">Search an address or let Freshiby detect your current location instantly.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsOpen(false)}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--freshiby-border)] bg-white/8 text-[var(--freshiby-text-soft)] transition hover:bg-white/10 hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={focusAddressInput}
                        className="group flex items-start gap-3 rounded-[20px] border border-[var(--freshiby-border)] bg-white/6 px-4 py-4 text-left transition hover:border-[rgba(245,114,10,0.18)] hover:bg-[rgba(245,114,10,0.08)]"
                      >
                        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[16px] bg-white/10 text-white">
                          <Search className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-white">Write your address</p>
                          <p className="mt-1 text-[11px] text-[var(--freshiby-text-muted)]">Type your area, landmark, or PIN for instant lookup.</p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={detectLocation}
                        disabled={loading}
                        className="group flex items-start gap-3 rounded-[20px] border border-[rgba(245,114,10,0.18)] bg-[rgba(245,114,10,0.1)] px-4 py-4 text-left transition hover:bg-[rgba(245,114,10,0.14)] disabled:cursor-not-allowed disabled:opacity-75"
                      >
                        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[16px] bg-white/10 text-[var(--freshiby-accent)]">
                          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Navigation className="h-4 w-4" />}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-white">{loading ? 'Detecting...' : 'Use my current location'}</p>
                          <p className="mt-1 text-[11px] text-[var(--freshiby-text-muted)]">One tap auto-detect for the fastest delivery estimate.</p>
                        </div>
                      </button>
                    </div>

                    <form onSubmit={handleManualSearchSubmit} className="mt-4">
                      <label
                        htmlFor="nav-location-address"
                        className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-[var(--freshiby-text-soft)]"
                      >
                        Write your address
                      </label>
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--freshiby-text-soft)]" />
                        <input
                          id="nav-location-address"
                          ref={searchInputRef}
                          value={manualQuery}
                          onChange={(event) => handleManualQueryChange(event.target.value)}
                          placeholder="Write your address"
                          className="freshiby-luxe-input h-12 w-full pl-11 pr-24 text-sm"
                          autoComplete="off"
                        />
                        <button
                          type="submit"
                          className="absolute right-1.5 top-1.5 inline-flex h-9 items-center justify-center rounded-[14px] bg-[linear-gradient(135deg,#22C55E_0%,#16A34A_100%)] px-3.5 text-sm font-semibold text-white shadow-[0_16px_30px_rgba(34,197,94,0.18)] transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
                          disabled={searchLoading && !manualResult}
                        >
                          {searchLoading && !manualResult ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Search'}
                        </button>
                      </div>
                    </form>

                    {manualQuery.trim().length > 0 && manualQuery.trim().length < 3 && !/^\d{6}$/u.test(manualQuery.trim()) && (
                      <div className="mt-3 rounded-[18px] border border-[var(--freshiby-border)] bg-white/6 px-4 py-3 text-xs text-[var(--freshiby-text-muted)]">
                        Type at least 3 letters, or enter a 6-digit PIN code.
                      </div>
                    )}

                    {manualError && (
                      <div className="mt-3 flex items-start gap-2 rounded-[18px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{manualError}</span>
                      </div>
                    )}

                    {manualResult && (
                      <button
                        type="button"
                        onClick={() => void applyManualLookup(manualResult)}
                        className="mt-3 flex w-full items-start gap-3 rounded-[20px] border border-[rgba(34,197,94,0.16)] bg-[rgba(34,197,94,0.1)] px-4 py-4 text-left transition hover:bg-[rgba(34,197,94,0.14)]"
                      >
                        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[16px] bg-white/10 text-[#4ADE80]">
                          <MapPin className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-white">
                            {buildShortLocationLabel(
                              manualResult.locationLabel,
                              manualResult.locality,
                              manualResult.city,
                              manualResult.query,
                              manualResult.pincode,
                              manualResult.postcode,
                            )}
                          </div>
                          <p className="mt-1 text-xs text-[var(--freshiby-text-muted)]">
                            {[
                              manualResult.city,
                              manualResult.state,
                              `${manualResult.postcode ?? manualResult.pincode ?? ''}`.trim(),
                            ]
                              .filter(Boolean)
                              .join(' | ') || 'Use this delivery point'}
                          </p>
                        </div>
                      </button>
                    )}

                    {location && (
                      <div className="mt-4 rounded-[22px] border border-[rgba(34,197,94,0.16)] bg-[rgba(34,197,94,0.1)] px-4 py-4 text-white shadow-[0_18px_40px_-26px_rgba(34,197,94,0.14)]">
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[16px] bg-white/10 text-[#4ADE80]">
                            <MapPin className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-white">{location.short}</p>
                            <p className="mt-1 text-[11px] text-[var(--freshiby-text-muted)]">
                              {location.city}
                              {location.pincode ? ` | ${location.pincode}` : ''}
                            </p>
                            <p className="mt-2 text-[11px] font-medium uppercase tracking-[0.18em] text-[#4ADE80]">
                              {displayArrival ? `Estimated arrival ${displayArrival}` : `Estimated delivery ${displayEta} mins`}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            </>
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  )
}

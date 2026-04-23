export const NAV_LOCATION_STORAGE_KEY = 'freshiby-location'
export const REDUX_LOCATION_STORAGE_KEY = 'freshiby_location'

export interface StoredDeliveryLocation {
  short: string
  city: string
  state?: string
  fullAddress?: string
  lat: number
  lon: number
  pincode: string
  etaMinutes?: number | null
  etaLabel?: string | null
  etaArrivalLabel?: string | null
  nearestStoreId?: string | null
  nearestStoreName?: string | null
  distanceLabel?: string | null
  lastUpdated?: string | null
}

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

export const buildShortLocationLabel = (...parts: Array<string | null | undefined>) => {
  for (const part of parts) {
    const trimmed = typeof part === 'string' ? part.trim() : ''
    if (trimmed) {
      return trimmed.split(',').slice(0, 3).join(', ').trim()
    }
  }

  return 'Your location'
}

export const formatEtaDurationLabel = (etaMinutes: number | null | undefined) => {
  if (!isFiniteNumber(etaMinutes)) return null
  return etaMinutes === 1 ? '1 minute' : `${Math.max(1, Math.round(etaMinutes))} minutes`
}

export const formatEtaArrivalLabel = (etaMinutes: number | null | undefined, baseDate = new Date()) => {
  if (!isFiniteNumber(etaMinutes)) return null

  const arrival = new Date(baseDate.getTime() + Math.max(1, Math.round(etaMinutes)) * 60 * 1000)
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(arrival)
}

const normalizeStoredLocation = (value: Partial<StoredDeliveryLocation> | null | undefined) => {
  if (!value || !isFiniteNumber(value.lat) || !isFiniteNumber(value.lon)) {
    return null
  }

  return {
    short: buildShortLocationLabel(value.fullAddress, value.short, value.city),
    city: typeof value.city === 'string' ? value.city.trim() : '',
    state: typeof value.state === 'string' ? value.state.trim() : '',
    fullAddress: typeof value.fullAddress === 'string' ? value.fullAddress.trim() : '',
    lat: value.lat,
    lon: value.lon,
    pincode: typeof value.pincode === 'string' ? value.pincode.trim() : '',
    etaMinutes: isFiniteNumber(value.etaMinutes) ? value.etaMinutes : null,
    etaLabel: typeof value.etaLabel === 'string' ? value.etaLabel.trim() : null,
    etaArrivalLabel: typeof value.etaArrivalLabel === 'string' ? value.etaArrivalLabel.trim() : null,
    nearestStoreId: typeof value.nearestStoreId === 'string' ? value.nearestStoreId : null,
    nearestStoreName: typeof value.nearestStoreName === 'string' ? value.nearestStoreName : null,
    distanceLabel: typeof value.distanceLabel === 'string' ? value.distanceLabel : null,
    lastUpdated: typeof value.lastUpdated === 'string' ? value.lastUpdated : null,
  } satisfies StoredDeliveryLocation
}

export const readStoredLocation = (): { location: StoredDeliveryLocation | null; etaMinutes: number | null } => {
  if (typeof window === 'undefined') {
    return { location: null, etaMinutes: null }
  }

  try {
    const navSaved = localStorage.getItem(NAV_LOCATION_STORAGE_KEY)
    if (navSaved) {
      const normalized = normalizeStoredLocation(JSON.parse(navSaved) as Partial<StoredDeliveryLocation>)
      if (normalized) {
        return { location: normalized, etaMinutes: normalized.etaMinutes ?? null }
      }
    }

    const reduxSaved = localStorage.getItem(REDUX_LOCATION_STORAGE_KEY)
    if (reduxSaved) {
      const parsed = JSON.parse(reduxSaved) as {
        lat?: number | null
        lng?: number | null
        city?: string | null
        state?: string | null
        short?: string | null
        fullAddress?: string | null
        pincode?: string | null
        etaMinutes?: number | null
        etaLabel?: string | null
        etaArrivalLabel?: string | null
        nearestStoreId?: string | null
        nearestStoreName?: string | null
        distanceLabel?: string | null
        lastUpdated?: string | null
      }

      const normalized = normalizeStoredLocation(
        isFiniteNumber(parsed.lat) && isFiniteNumber(parsed.lng)
          ? {
              short: parsed.short ?? undefined,
              city: parsed.city ?? undefined,
              state: parsed.state ?? undefined,
              fullAddress: parsed.fullAddress ?? undefined,
              lat: parsed.lat,
              lon: parsed.lng,
              pincode: parsed.pincode ?? undefined,
              etaMinutes: parsed.etaMinutes ?? undefined,
              etaLabel: parsed.etaLabel ?? undefined,
              etaArrivalLabel: parsed.etaArrivalLabel ?? undefined,
              nearestStoreId: parsed.nearestStoreId ?? undefined,
              nearestStoreName: parsed.nearestStoreName ?? undefined,
              distanceLabel: parsed.distanceLabel ?? undefined,
              lastUpdated: parsed.lastUpdated ?? undefined,
            }
          : null,
      )

      if (normalized) {
        return { location: normalized, etaMinutes: normalized.etaMinutes ?? null }
      }
    }
  } catch {
    /* ignore storage parse errors */
  }

  return { location: null, etaMinutes: null }
}

export const persistStoredLocation = (
  nextLocation: StoredDeliveryLocation,
  etaMinutesOverride?: number | null,
) => {
  if (typeof window === 'undefined') return

  const safeEta = isFiniteNumber(etaMinutesOverride)
    ? Math.max(1, Math.round(etaMinutesOverride))
    : isFiniteNumber(nextLocation.etaMinutes)
      ? Math.max(1, Math.round(nextLocation.etaMinutes))
      : null

  const normalizedLocation = normalizeStoredLocation({
    ...nextLocation,
    etaMinutes: safeEta,
    etaLabel: nextLocation.etaLabel ?? formatEtaDurationLabel(safeEta),
    etaArrivalLabel: nextLocation.etaArrivalLabel ?? formatEtaArrivalLabel(safeEta),
    lastUpdated: nextLocation.lastUpdated ?? new Date().toISOString(),
  })

  if (!normalizedLocation) return

  try {
    localStorage.setItem(NAV_LOCATION_STORAGE_KEY, JSON.stringify(normalizedLocation))

    localStorage.setItem(
      REDUX_LOCATION_STORAGE_KEY,
      JSON.stringify({
        lat: normalizedLocation.lat,
        lng: normalizedLocation.lon,
        city: normalizedLocation.city || normalizedLocation.short,
        state: normalizedLocation.state || null,
        short: normalizedLocation.short,
        fullAddress: normalizedLocation.fullAddress || normalizedLocation.short,
        pincode: normalizedLocation.pincode || null,
        nearestStoreId: normalizedLocation.nearestStoreId ?? null,
        nearestStoreName: normalizedLocation.nearestStoreName ?? null,
        etaMinutes: normalizedLocation.etaMinutes ?? null,
        etaLabel: normalizedLocation.etaLabel ?? null,
        etaArrivalLabel: normalizedLocation.etaArrivalLabel ?? null,
        distanceLabel: normalizedLocation.distanceLabel ?? null,
        lastUpdated: normalizedLocation.lastUpdated ?? null,
      }),
    )
  } catch {
    /* ignore storage errors */
  }
}

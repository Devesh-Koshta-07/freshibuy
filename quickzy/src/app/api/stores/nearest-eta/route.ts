import { NextRequest, NextResponse } from 'next/server'

import { estimateEtaQuick } from '@/lib/deliveryEta'
import { formatEtaArrivalLabel, formatEtaDurationLabel } from '@/lib/locationStorage'
import { getSupabase } from '@/lib/supabase'

const DEFAULT_ETA_MINUTES = 8

type StoreRow = {
  id: string
  name: string
  lat: number | string
  lng: number | string
  base_eta_minutes?: number | null
}

const toNumber = (value: unknown) => {
  const numeric = typeof value === 'string' ? Number.parseFloat(value) : Number(value)
  return Number.isFinite(numeric) ? numeric : null
}

const haversineDistanceKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const earthRadiusKm = 6371
  const toRad = (value: number) => (value * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export async function GET(req: NextRequest) {
  const lat = toNumber(req.nextUrl.searchParams.get('lat'))
  const lon = toNumber(req.nextUrl.searchParams.get('lon'))

  if (lat === null || lon === null) {
    return NextResponse.json({
      etaMinutes: DEFAULT_ETA_MINUTES,
      etaLabel: formatEtaDurationLabel(DEFAULT_ETA_MINUTES),
      etaArrivalLabel: formatEtaArrivalLabel(DEFAULT_ETA_MINUTES),
      distanceKm: null,
      storeName: null,
    })
  }

  try {
    const supabase = getSupabase()
    const { data, error } = await supabase
      .from('stores')
      .select('id,name,lat,lng,base_eta_minutes')
      .eq('is_active', true)

    if (error) {
      throw new Error(error.message)
    }

    const stores = Array.isArray(data) ? (data as StoreRow[]) : []
    let nearestDistanceKm = Number.POSITIVE_INFINITY
    let nearestStore: StoreRow | null = null

    for (const store of stores) {
      const storeLat = toNumber(store.lat)
      const storeLng = toNumber(store.lng)
      if (storeLat === null || storeLng === null) continue

      const distanceKm = haversineDistanceKm(lat, lon, storeLat, storeLng)
      if (distanceKm < nearestDistanceKm) {
        nearestDistanceKm = distanceKm
        nearestStore = store
      }
    }

    if (!nearestStore || !Number.isFinite(nearestDistanceKm)) {
      return NextResponse.json({
        etaMinutes: DEFAULT_ETA_MINUTES,
        etaLabel: formatEtaDurationLabel(DEFAULT_ETA_MINUTES),
        etaArrivalLabel: formatEtaArrivalLabel(DEFAULT_ETA_MINUTES),
        distanceKm: null,
        storeName: null,
      })
    }

    const baseEtaMinutes = Math.max(1, Math.round(toNumber(nearestStore.base_eta_minutes) ?? 15))
    const etaMinutes = estimateEtaQuick(nearestDistanceKm, baseEtaMinutes)

    return NextResponse.json({
      etaMinutes,
      etaLabel: formatEtaDurationLabel(etaMinutes),
      etaArrivalLabel: formatEtaArrivalLabel(etaMinutes),
      distanceKm: Math.round(nearestDistanceKm * 10) / 10,
      storeName: nearestStore.name,
    })
  } catch (error) {
    console.error('[nearest-eta] Error:', error)
    return NextResponse.json({
      etaMinutes: DEFAULT_ETA_MINUTES,
      etaLabel: formatEtaDurationLabel(DEFAULT_ETA_MINUTES),
      etaArrivalLabel: formatEtaArrivalLabel(DEFAULT_ETA_MINUTES),
      distanceKm: null,
      storeName: null,
    })
  }
}

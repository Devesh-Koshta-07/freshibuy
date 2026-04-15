import {
  optimizeDeliveryRoute,
  optimizeDeliveryRouteWithTravelMatrix,
  type DeliveryRoutePoint,
  type DeliveryRouteStopInput,
  type DeliveryRoutingProviderName,
  type DeliveryTravelMatrix,
  type OptimizedDeliveryRoute,
} from '@/lib/deliveryRouteOptimizer'

type RoutingProviderPreference = DeliveryRoutingProviderName | 'auto'

type ConfiguredRoutingProvider =
  | {
      provider: 'heuristic'
      usesTrafficData: false
      timeoutMs: number
    }
  | {
      provider: 'osrm'
      usesTrafficData: false
      timeoutMs: number
      baseUrl: string
    }
  | {
      provider: 'mapbox'
      usesTrafficData: boolean
      timeoutMs: number
      accessToken: string
      baseUrl: string
      profile: string
    }
  | {
      provider: 'google'
      usesTrafficData: boolean
      timeoutMs: number
      apiKey: string
      baseUrl: string
      routingPreference: 'TRAFFIC_UNAWARE' | 'TRAFFIC_AWARE' | 'TRAFFIC_AWARE_OPTIMAL'
    }

type TravelMatrixPayload = {
  distancesMeters: Array<Array<number | null>>
  durationsMinutes: Array<Array<number | null>>
}

const DEFAULT_ROUTING_TIMEOUT_MS = 7000
const DEFAULT_MAPBOX_BASE_URL = 'https://api.mapbox.com'
const DEFAULT_MAPBOX_PROFILE = 'mapbox/driving-traffic'
const DEFAULT_GOOGLE_BASE_URL = 'https://routes.googleapis.com'
const DEFAULT_OSRM_BASE_URL = 'https://router.project-osrm.org'

const normalizeRoutingProviderPreference = (value?: string | null): RoutingProviderPreference => {
  const normalized = (value ?? '').trim().toLowerCase()
  switch (normalized) {
    case 'auto':
    case 'google':
    case 'mapbox':
    case 'osrm':
    case 'heuristic':
      return normalized
    default:
      return 'auto'
  }
}

const parseTimeoutMs = (value?: string | null) => {
  const parsed = Number.parseInt((value ?? '').trim(), 10)
  return Number.isFinite(parsed) && parsed >= 1000 ? parsed : DEFAULT_ROUTING_TIMEOUT_MS
}

const normalizeBaseUrl = (value?: string | null) => (value ?? '').trim().replace(/\/+$/, '')

const normalizeMapboxProfile = (value?: string | null) => {
  const normalized = (value ?? '').trim().replace(/^\/+|\/+$/g, '')
  return normalized || DEFAULT_MAPBOX_PROFILE
}

const normalizeGoogleRoutingPreference = (
  value?: string | null,
): 'TRAFFIC_UNAWARE' | 'TRAFFIC_AWARE' | 'TRAFFIC_AWARE_OPTIMAL' => {
  switch ((value ?? '').trim().toUpperCase()) {
    case 'TRAFFIC_UNAWARE':
    case 'TRAFFIC_AWARE':
    case 'TRAFFIC_AWARE_OPTIMAL':
      return (value ?? '').trim().toUpperCase() as 'TRAFFIC_UNAWARE' | 'TRAFFIC_AWARE' | 'TRAFFIC_AWARE_OPTIMAL'
    default:
      return 'TRAFFIC_AWARE_OPTIMAL'
  }
}

const shouldUsePublicOsrmFallback = () => {
  const normalized = (process.env.ENABLE_PUBLIC_OSRM_FALLBACK ?? 'true').trim().toLowerCase()
  return normalized !== '0' && normalized !== 'false' && normalized !== 'no'
}

const resolveConfiguredRoutingProvider = (): ConfiguredRoutingProvider => {
  const preference = normalizeRoutingProviderPreference(process.env.DELIVERY_ROUTING_PROVIDER)
  const timeoutMs = parseTimeoutMs(process.env.DELIVERY_ROUTING_TIMEOUT_MS)

  const googleApiKey = (process.env.GOOGLE_ROUTES_API_KEY ?? '').trim()
  const mapboxAccessToken = (process.env.MAPBOX_ACCESS_TOKEN ?? '').trim()
  const configuredOsrmBaseUrl = normalizeBaseUrl(process.env.OSRM_BASE_URL)
  const osrmBaseUrl =
    configuredOsrmBaseUrl || (shouldUsePublicOsrmFallback() ? DEFAULT_OSRM_BASE_URL : '')

  const googleProvider: ConfiguredRoutingProvider | null = googleApiKey
    ? {
        provider: 'google',
        usesTrafficData: normalizeGoogleRoutingPreference(process.env.GOOGLE_ROUTES_ROUTING_PREFERENCE) !== 'TRAFFIC_UNAWARE',
        timeoutMs,
        apiKey: googleApiKey,
        baseUrl: normalizeBaseUrl(process.env.GOOGLE_ROUTES_BASE_URL) || DEFAULT_GOOGLE_BASE_URL,
        routingPreference: normalizeGoogleRoutingPreference(process.env.GOOGLE_ROUTES_ROUTING_PREFERENCE),
      }
    : null

  const mapboxProfile = normalizeMapboxProfile(process.env.MAPBOX_ROUTING_PROFILE)
  const mapboxProvider: ConfiguredRoutingProvider | null = mapboxAccessToken
    ? {
        provider: 'mapbox',
        usesTrafficData: mapboxProfile.includes('traffic'),
        timeoutMs,
        accessToken: mapboxAccessToken,
        baseUrl: normalizeBaseUrl(process.env.MAPBOX_BASE_URL) || DEFAULT_MAPBOX_BASE_URL,
        profile: mapboxProfile,
      }
    : null

  const osrmProvider: ConfiguredRoutingProvider | null = osrmBaseUrl
    ? {
        provider: 'osrm',
        usesTrafficData: false,
        timeoutMs,
        baseUrl: osrmBaseUrl,
      }
    : null

  if (preference === 'auto') {
    return googleProvider ?? mapboxProvider ?? osrmProvider ?? { provider: 'heuristic', usesTrafficData: false, timeoutMs }
  }

  if (preference === 'google' && googleProvider) return googleProvider
  if (preference === 'mapbox' && mapboxProvider) return mapboxProvider
  if (preference === 'osrm' && osrmProvider) return osrmProvider

  return { provider: 'heuristic', usesTrafficData: false, timeoutMs }
}

const debugRoutingFailure = (message: string, error: unknown) => {
  if (process.env.NODE_ENV !== 'production') {
    console.warn(`[delivery-routing] ${message}`, error)
  }
}

const hasValidCoordinates = (point?: DeliveryRoutePoint | null) =>
  Number.isFinite(point?.latitude) && Number.isFinite(point?.longitude)

const encodeCoordinateList = (points: DeliveryRoutePoint[]) =>
  points.map((point) => `${point.longitude},${point.latitude}`).join(';')

const toRoadPathCoordinates = (coordinates?: unknown): DeliveryRoutePoint[] | null => {
  if (!Array.isArray(coordinates)) return null

  const path = coordinates
    .map((coordinate) => {
      if (!Array.isArray(coordinate) || coordinate.length < 2) return null
      const [longitude, latitude] = coordinate
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
      return {
        latitude: Number(latitude),
        longitude: Number(longitude),
      }
    })
    .filter((point): point is DeliveryRoutePoint => Boolean(point))
    .filter((point, index, list) => {
      if (index === 0) return true
      const previous = list[index - 1]
      return previous.latitude !== point.latitude || previous.longitude !== point.longitude
    })

  return path.length >= 2 ? path : null
}

const toGoogleWaypoint = (point: DeliveryRoutePoint) => ({
  location: {
    latLng: {
      latitude: point.latitude,
      longitude: point.longitude,
    },
  },
})

const parseGoogleDurationMinutes = (value?: string | null) => {
  if (typeof value !== 'string') return null
  const normalized = value.trim()
  if (!normalized.endsWith('s')) return null
  const seconds = Number.parseFloat(normalized.slice(0, -1))
  return Number.isFinite(seconds) && seconds >= 0 ? seconds / 60 : null
}

const createNullMatrix = (size: number): Array<Array<number | null>> =>
  Array.from({ length: size }, (_, rowIndex) =>
    Array.from({ length: size }, (_, columnIndex) => (rowIndex === columnIndex ? 0 : null)),
  )

async function fetchTextWithTimeout(url: string, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' })
    const body = await response.text()
    if (!response.ok) {
      throw new Error(body || `${response.status} ${response.statusText}`)
    }
    return body
  } finally {
    clearTimeout(timeout)
  }
}

const fetchJsonWithTimeout = async <T>(url: string, init: RequestInit, timeoutMs: number) => {
  const body = await fetchTextWithTimeout(url, init, timeoutMs)
  return JSON.parse(body) as T
}

const getOsrmMatrix = async (
  provider: Extract<ConfiguredRoutingProvider, { provider: 'osrm' }>,
  points: DeliveryRoutePoint[],
): Promise<TravelMatrixPayload> => {
  const coordinates = encodeCoordinateList(points)
  const searchParams = new URLSearchParams({
    annotations: 'distance,duration',
  })

  const url = `${provider.baseUrl}/table/v1/driving/${coordinates}?${searchParams.toString()}`
  const payload = await fetchJsonWithTimeout<{
    code?: string
    distances?: Array<Array<number | null>>
    durations?: Array<Array<number | null>>
  }>(url, { method: 'GET' }, provider.timeoutMs)

  if (payload.code !== 'Ok') {
    throw new Error(`OSRM table failed with code ${payload.code ?? 'unknown'}`)
  }

  return {
    distancesMeters: Array.isArray(payload.distances) ? payload.distances : createNullMatrix(points.length),
    durationsMinutes:
      Array.isArray(payload.durations)
        ? payload.durations.map((row) => row.map((value) => (typeof value === 'number' ? value / 60 : null)))
        : createNullMatrix(points.length),
  }
}

const getMapboxMatrix = async (
  provider: Extract<ConfiguredRoutingProvider, { provider: 'mapbox' }>,
  points: DeliveryRoutePoint[],
): Promise<TravelMatrixPayload> => {
  const coordinates = encodeCoordinateList(points)
  const searchParams = new URLSearchParams({
    annotations: 'distance,duration',
    access_token: provider.accessToken,
  })

  const url = `${provider.baseUrl}/directions-matrix/v1/${provider.profile}/${coordinates}?${searchParams.toString()}`
  const payload = await fetchJsonWithTimeout<{
    code?: string
    distances?: Array<Array<number | null>>
    durations?: Array<Array<number | null>>
  }>(url, { method: 'GET' }, provider.timeoutMs)

  if (payload.code !== 'Ok') {
    throw new Error(`Mapbox matrix failed with code ${payload.code ?? 'unknown'}`)
  }

  return {
    distancesMeters: Array.isArray(payload.distances) ? payload.distances : createNullMatrix(points.length),
    durationsMinutes:
      Array.isArray(payload.durations)
        ? payload.durations.map((row) => row.map((value) => (typeof value === 'number' ? value / 60 : null)))
        : createNullMatrix(points.length),
  }
}

const parseGoogleMatrixElements = (body: string) => {
  const trimmed = body.trim()
  if (!trimmed) return [] as Array<Record<string, unknown>>

  try {
    const parsed = JSON.parse(trimmed)
    if (Array.isArray(parsed)) return parsed as Array<Record<string, unknown>>
    if (parsed && typeof parsed === 'object') return [parsed as Record<string, unknown>]
  } catch {
    // Google can stream newline-delimited JSON objects for this endpoint.
  }

  return trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Record<string, unknown>)
}

const getGoogleMatrix = async (
  provider: Extract<ConfiguredRoutingProvider, { provider: 'google' }>,
  points: DeliveryRoutePoint[],
): Promise<TravelMatrixPayload> => {
  const body = await fetchTextWithTimeout(
    `${provider.baseUrl}/distanceMatrix/v2:computeRouteMatrix`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': provider.apiKey,
        'X-Goog-FieldMask': 'originIndex,destinationIndex,distanceMeters,duration,status',
      },
      body: JSON.stringify({
        origins: points.map((point) => ({ waypoint: toGoogleWaypoint(point) })),
        destinations: points.map((point) => ({ waypoint: toGoogleWaypoint(point) })),
        travelMode: 'DRIVE',
        routingPreference: provider.routingPreference,
        departureTime: new Date().toISOString(),
        units: 'METRIC',
      }),
    },
    provider.timeoutMs,
  )

  const distancesMeters = createNullMatrix(points.length)
  const durationsMinutes = createNullMatrix(points.length)

  parseGoogleMatrixElements(body).forEach((element) => {
    const originIndex = typeof element.originIndex === 'number' ? element.originIndex : -1
    const destinationIndex = typeof element.destinationIndex === 'number' ? element.destinationIndex : -1
    if (originIndex < 0 || destinationIndex < 0) return

    const status = element.status as { code?: number } | undefined
    if (status && typeof status.code === 'number' && status.code !== 0) return

    const distanceMeters =
      typeof element.distanceMeters === 'number' && Number.isFinite(element.distanceMeters)
        ? element.distanceMeters
        : null
    const durationMinutes = parseGoogleDurationMinutes(typeof element.duration === 'string' ? element.duration : null)

    distancesMeters[originIndex]![destinationIndex] = distanceMeters
    durationsMinutes[originIndex]![destinationIndex] = durationMinutes
  })

  return {
    distancesMeters,
    durationsMinutes,
  }
}

const getProviderMatrix = async (
  provider: Exclude<ConfiguredRoutingProvider, { provider: 'heuristic' }>,
  points: DeliveryRoutePoint[],
) => {
  switch (provider.provider) {
    case 'osrm':
      return getOsrmMatrix(provider, points)
    case 'mapbox':
      return getMapboxMatrix(provider, points)
    case 'google':
      return getGoogleMatrix(provider, points)
  }
}

const getOsrmRoutePath = async (
  provider: Extract<ConfiguredRoutingProvider, { provider: 'osrm' }>,
  points: DeliveryRoutePoint[],
) => {
  const coordinates = encodeCoordinateList(points)
  const searchParams = new URLSearchParams({
    overview: 'full',
    geometries: 'geojson',
    steps: 'false',
  })

  const url = `${provider.baseUrl}/route/v1/driving/${coordinates}?${searchParams.toString()}`
  const payload = await fetchJsonWithTimeout<{
    code?: string
    routes?: Array<{ geometry?: { coordinates?: unknown } }>
  }>(url, { method: 'GET' }, provider.timeoutMs)

  if (payload.code !== 'Ok') {
    throw new Error(`OSRM route failed with code ${payload.code ?? 'unknown'}`)
  }

  return toRoadPathCoordinates(payload.routes?.[0]?.geometry?.coordinates)
}

const getMapboxRoutePath = async (
  provider: Extract<ConfiguredRoutingProvider, { provider: 'mapbox' }>,
  points: DeliveryRoutePoint[],
) => {
  const coordinates = encodeCoordinateList(points)
  const searchParams = new URLSearchParams({
    access_token: provider.accessToken,
    overview: 'full',
    geometries: 'geojson',
    steps: 'false',
  })

  const url = `${provider.baseUrl}/directions/v5/${provider.profile}/${coordinates}?${searchParams.toString()}`
  const payload = await fetchJsonWithTimeout<{
    code?: string
    routes?: Array<{ geometry?: { coordinates?: unknown } }>
  }>(url, { method: 'GET' }, provider.timeoutMs)

  if (payload.code !== 'Ok') {
    throw new Error(`Mapbox route failed with code ${payload.code ?? 'unknown'}`)
  }

  return toRoadPathCoordinates(payload.routes?.[0]?.geometry?.coordinates)
}

const getGoogleRoutePath = async (
  provider: Extract<ConfiguredRoutingProvider, { provider: 'google' }>,
  points: DeliveryRoutePoint[],
) => {
  const [origin, ...remaining] = points
  const destination = remaining[remaining.length - 1]
  const intermediates = remaining.slice(0, -1)

  if (!origin || !destination) return null

  const payload = await fetchJsonWithTimeout<{
    routes?: Array<{
      polyline?: {
        geoJsonLinestring?: {
          coordinates?: unknown
        }
      }
    }>
  }>(
    `${provider.baseUrl}/directions/v2:computeRoutes`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': provider.apiKey,
        'X-Goog-FieldMask': 'routes.polyline.geoJsonLinestring',
      },
      body: JSON.stringify({
        origin: toGoogleWaypoint(origin),
        destination: toGoogleWaypoint(destination),
        intermediates: intermediates.map(toGoogleWaypoint),
        travelMode: 'DRIVE',
        routingPreference: provider.routingPreference,
        departureTime: new Date().toISOString(),
        units: 'METRIC',
        polylineEncoding: 'GEO_JSON_LINESTRING',
      }),
    },
    provider.timeoutMs,
  )

  return toRoadPathCoordinates(payload.routes?.[0]?.polyline?.geoJsonLinestring?.coordinates)
}

const getProviderRoutePath = async (
  provider: Exclude<ConfiguredRoutingProvider, { provider: 'heuristic' }>,
  points: DeliveryRoutePoint[],
) => {
  switch (provider.provider) {
    case 'osrm':
      return getOsrmRoutePath(provider, points)
    case 'mapbox':
      return getMapboxRoutePath(provider, points)
    case 'google':
      return getGoogleRoutePath(provider, points)
  }
}

const toCoordinateStops = (stops: DeliveryRouteStopInput[]) =>
  (Array.isArray(stops) ? stops : []).filter(
    (stop): stop is DeliveryRouteStopInput & Required<Pick<DeliveryRouteStopInput, 'latitude' | 'longitude'>> =>
      Number.isFinite(stop.latitude) && Number.isFinite(stop.longitude),
  )

const toOrderedPathPoints = (origin: DeliveryRoutePoint | null | undefined, points: DeliveryRoutePoint[]) => [
  ...(hasValidCoordinates(origin) ? [origin as DeliveryRoutePoint] : []),
  ...points,
]

const withRoadPath = ({
  route,
  provider,
  pathCoordinates,
}: {
  route: OptimizedDeliveryRoute
  provider: Exclude<ConfiguredRoutingProvider, { provider: 'heuristic' }>
  pathCoordinates: DeliveryRoutePoint[] | null
}) =>
  pathCoordinates?.length
    ? {
        ...route,
        routingProvider: provider.provider,
        routingMode: 'road' as const,
        usesTrafficData: provider.usesTrafficData,
        pathCoordinates,
      }
    : route

export async function buildDeliveryRoutePlan({
  origin,
  stops,
  includePathGeometry = false,
  now,
  averageSpeedKmh,
  targetDeliveryMinutes,
  stopServiceMinutes,
}: {
  origin?: DeliveryRoutePoint | null
  stops: DeliveryRouteStopInput[]
  includePathGeometry?: boolean
  now?: Date
  averageSpeedKmh?: number
  targetDeliveryMinutes?: number
  stopServiceMinutes?: number
}): Promise<OptimizedDeliveryRoute> {
  const heuristicRoute = optimizeDeliveryRoute({
    origin,
    stops,
    now,
    averageSpeedKmh,
    targetDeliveryMinutes,
    stopServiceMinutes,
  })

  const provider = resolveConfiguredRoutingProvider()
  if (provider.provider === 'heuristic') {
    return heuristicRoute
  }

  const coordinateStops = toCoordinateStops(stops)
  const directPathPoints = toOrderedPathPoints(
    origin,
    coordinateStops.map((stop) => ({
      latitude: Number(stop.latitude),
      longitude: Number(stop.longitude),
    })),
  )

  // Single-drop tracking should prioritize road geometry immediately instead of
  // waiting for a matrix + route sequence.
  if (includePathGeometry && coordinateStops.length === 1 && directPathPoints.length >= 2) {
    try {
      const directPathCoordinates = await getProviderRoutePath(provider, directPathPoints)
      if (directPathCoordinates?.length) {
        return withRoadPath({
          route: heuristicRoute,
          provider,
          pathCoordinates: directPathCoordinates,
        })
      }
    } catch (directPathError) {
      debugRoutingFailure('Single-stop path lookup failed, falling back to matrix routing.', directPathError)
    }
  }

  const matrixPoints = [
    ...(hasValidCoordinates(origin) ? [origin as DeliveryRoutePoint] : []),
    ...coordinateStops.map((stop) => ({
      latitude: Number(stop.latitude),
      longitude: Number(stop.longitude),
    })),
  ]

  if (matrixPoints.length < 2) {
    return heuristicRoute
  }

  try {
    const matrixPayload = await getProviderMatrix(provider, matrixPoints)
    const travelMatrix: DeliveryTravelMatrix = {
      includesOrigin: hasValidCoordinates(origin),
      distancesMeters: matrixPayload.distancesMeters,
      durationsMinutes: matrixPayload.durationsMinutes,
    }

    const roadRoute = optimizeDeliveryRouteWithTravelMatrix({
      origin,
      stops,
      now,
      averageSpeedKmh,
      targetDeliveryMinutes,
      stopServiceMinutes,
      travelMatrix,
      routingProvider: provider.provider,
      usesTrafficData: provider.usesTrafficData,
    })

    if (!includePathGeometry) {
      return roadRoute
    }

    const orderedPathPoints = [
      ...(hasValidCoordinates(roadRoute.origin) ? [roadRoute.origin as DeliveryRoutePoint] : []),
      ...roadRoute.stops
        .map((stop) => stop.destination)
        .filter((point): point is DeliveryRoutePoint => hasValidCoordinates(point)),
    ]

    if (orderedPathPoints.length < 2) {
      return roadRoute
    }

    try {
      const pathCoordinates = await getProviderRoutePath(provider, orderedPathPoints)
      return withRoadPath({
        route: roadRoute,
        provider,
        pathCoordinates,
      })
    } catch (pathError) {
      debugRoutingFailure('Falling back to provider ETA without route geometry.', pathError)
      return roadRoute
    }
  } catch (matrixError) {
    debugRoutingFailure('Falling back to heuristic routing.', matrixError)
    if (includePathGeometry && directPathPoints.length >= 2) {
      try {
        const pathCoordinates = await getProviderRoutePath(provider, directPathPoints)
        return withRoadPath({
          route: heuristicRoute,
          provider,
          pathCoordinates,
        })
      } catch (pathError) {
        debugRoutingFailure('Road path fallback failed after matrix error.', pathError)
      }
    }

    return heuristicRoute
  }
}

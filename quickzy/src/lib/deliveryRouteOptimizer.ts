export type DeliveryRoutePoint = {
  latitude: number
  longitude: number
}

export type DeliveryRouteStopInput = {
  assignmentId: string
  orderId?: string
  orderNumber?: string
  customerName?: string
  mobile?: string
  fullAddress?: string
  storeName?: string
  itemCount?: number
  totalAmount?: number
  createdAt?: string | Date
  acceptedAt?: string | Date
  latitude?: number
  longitude?: number
}

export type DeliveryRoutingProviderName = 'heuristic' | 'osrm' | 'mapbox' | 'google'
export type DeliveryRoutingMode = 'heuristic' | 'road'

export type DeliveryTravelMatrix = {
  includesOrigin: boolean
  distancesMeters: Array<Array<number | null>>
  durationsMinutes: Array<Array<number | null>>
}

export type OptimizedDeliveryStop = DeliveryRouteStopInput & {
  sequence: number
  hasCoordinates: boolean
  destination: DeliveryRoutePoint | null
  legDistanceMeters: number | null
  legDurationMinutes: number | null
  cumulativeDistanceMeters: number | null
  cumulativeDurationMinutes: number | null
  estimatedArrivalAt: string | null
  targetArrivalAt: string | null
  latenessMinutes: number
  isLate: boolean
}

export type OptimizedDeliveryRoute = {
  generatedAt: string
  origin: DeliveryRoutePoint | null
  stopCount: number
  totalDistanceMeters: number
  totalDurationMinutes: number
  totalLatenessMinutes: number
  delayedStopCount: number
  nextStopAssignmentId: string | null
  routingProvider: DeliveryRoutingProviderName
  routingMode: DeliveryRoutingMode
  usesTrafficData: boolean
  pathCoordinates: DeliveryRoutePoint[] | null
  stops: OptimizedDeliveryStop[]
}

export const DEFAULT_DELIVERY_TARGET_MINUTES = 45
export const DEFAULT_DELIVERY_SPEED_KMH = 22
export const DEFAULT_DELIVERY_STOP_SERVICE_MINUTES = 4

const MINUTE_MS = 60 * 1000

type NormalizedDeliveryStop = ReturnType<typeof normalizeStop> & {
  matrixIndex: number
}

const hasValidCoordinates = (latitude?: number, longitude?: number) =>
  Number.isFinite(latitude) && Number.isFinite(longitude)

const toDate = (value?: string | Date) => {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const toIso = (value?: Date | null) => (value ? value.toISOString() : null)

const toOrderNumber = (value?: string) => {
  if (!value) return undefined
  const tail = value.slice(-6)
  const numeric = Number.parseInt(tail, 16)
  const stable = Number.isFinite(numeric) ? numeric % 100000 : 0
  return `#QZ${String(stable).padStart(5, '0')}`
}

export const haversineMeters = (from: DeliveryRoutePoint, to: DeliveryRoutePoint) => {
  const toRad = (value: number) => (value * Math.PI) / 180
  const earthRadius = 6371000
  const dLat = toRad(to.latitude - from.latitude)
  const dLon = toRad(to.longitude - from.longitude)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.latitude)) * Math.cos(toRad(to.latitude)) * Math.sin(dLon / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(earthRadius * c)
}

const travelMinutesForMeters = (distanceMeters: number, averageSpeedKmh: number) => {
  const metersPerMinute = Math.max(1, (averageSpeedKmh * 1000) / 60)
  return distanceMeters / metersPerMinute
}

const targetArrivalForStop = (stop: DeliveryRouteStopInput, targetMinutes: number) => {
  const baseline = toDate(stop.createdAt) ?? toDate(stop.acceptedAt)
  if (!baseline) return null
  return new Date(baseline.getTime() + targetMinutes * MINUTE_MS)
}

const normalizeStop = (stop: DeliveryRouteStopInput) => {
  const hasCoordinatesForStop = hasValidCoordinates(stop.latitude, stop.longitude)
  return {
    ...stop,
    orderNumber: stop.orderNumber ?? toOrderNumber(stop.orderId),
    destination: hasCoordinatesForStop
      ? ({
          latitude: Number(stop.latitude),
          longitude: Number(stop.longitude),
        } satisfies DeliveryRoutePoint)
      : null,
    hasCoordinates: hasCoordinatesForStop,
  }
}

const toRoundedPositiveNumber = (value?: number | null) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null

const getHeuristicTravelEstimate = ({
  currentPoint,
  destination,
  averageSpeedKmh,
}: {
  currentPoint: DeliveryRoutePoint | null
  destination: DeliveryRoutePoint | null
  averageSpeedKmh: number
}) => {
  if (!currentPoint || !destination) {
    return {
      distanceMeters: 0,
      durationMinutes: 0,
    }
  }

  const distanceMeters = haversineMeters(currentPoint, destination)
  return {
    distanceMeters,
    durationMinutes: travelMinutesForMeters(distanceMeters, averageSpeedKmh),
  }
}

const getMatrixTravelEstimate = ({
  matrix,
  currentMatrixIndex,
  nextMatrixIndex,
  currentPoint,
  destination,
  averageSpeedKmh,
}: {
  matrix?: DeliveryTravelMatrix
  currentMatrixIndex: number | null
  nextMatrixIndex: number
  currentPoint: DeliveryRoutePoint | null
  destination: DeliveryRoutePoint | null
  averageSpeedKmh: number
}) => {
  if (currentMatrixIndex === null || !matrix) {
    return getHeuristicTravelEstimate({ currentPoint, destination, averageSpeedKmh })
  }

  const matrixDistance = toRoundedPositiveNumber(matrix.distancesMeters[currentMatrixIndex]?.[nextMatrixIndex])
  const matrixDuration = toRoundedPositiveNumber(matrix.durationsMinutes[currentMatrixIndex]?.[nextMatrixIndex])

  if (matrixDistance !== null && matrixDuration !== null) {
    return {
      distanceMeters: matrixDistance,
      durationMinutes: matrixDuration,
    }
  }

  return getHeuristicTravelEstimate({ currentPoint, destination, averageSpeedKmh })
}

function optimizeDeliveryRouteCore({
  origin,
  stops,
  now = new Date(),
  averageSpeedKmh = DEFAULT_DELIVERY_SPEED_KMH,
  targetDeliveryMinutes = DEFAULT_DELIVERY_TARGET_MINUTES,
  stopServiceMinutes = DEFAULT_DELIVERY_STOP_SERVICE_MINUTES,
  travelMatrix,
  routingProvider = 'heuristic',
  routingMode = 'heuristic',
  usesTrafficData = false,
  pathCoordinates = null,
}: {
  origin?: DeliveryRoutePoint | null
  stops: DeliveryRouteStopInput[]
  now?: Date
  averageSpeedKmh?: number
  targetDeliveryMinutes?: number
  stopServiceMinutes?: number
  travelMatrix?: DeliveryTravelMatrix
  routingProvider?: DeliveryRoutingProviderName
  routingMode?: DeliveryRoutingMode
  usesTrafficData?: boolean
  pathCoordinates?: DeliveryRoutePoint[] | null
}): OptimizedDeliveryRoute {
  const normalizedOrigin =
    origin && hasValidCoordinates(origin.latitude, origin.longitude)
      ? { latitude: origin.latitude, longitude: origin.longitude }
      : null

  const normalizedStops = (Array.isArray(stops) ? stops : []).map(normalizeStop)
  const matrixStartIndex = normalizedOrigin && travelMatrix?.includesOrigin ? 1 : 0
  const coordinateStops: NormalizedDeliveryStop[] = normalizedStops
    .filter((stop) => stop.hasCoordinates)
    .map((stop, index) => ({
      ...stop,
      matrixIndex: matrixStartIndex + index,
    }))
  const missingCoordinateStops = normalizedStops.filter((stop) => !stop.hasCoordinates)
  const generatedAt = now.toISOString()
  const routeStops: OptimizedDeliveryStop[] = []

  let remaining = [...coordinateStops]
  let currentPoint = normalizedOrigin
  let currentMatrixIndex = normalizedOrigin && travelMatrix?.includesOrigin ? 0 : null
  let elapsedMinutes = 0
  let cumulativeDistanceMeters = 0
  let totalLatenessMinutes = 0

  while (remaining.length) {
    const ranked = remaining
      .map((stop) => {
        const travelEstimate = getMatrixTravelEstimate({
          matrix: travelMatrix,
          currentMatrixIndex,
          nextMatrixIndex: stop.matrixIndex,
          currentPoint,
          destination: stop.destination,
          averageSpeedKmh,
        })
        const targetArrival = targetArrivalForStop(stop, targetDeliveryMinutes)
        const minutesUntilTarget = targetArrival ? (targetArrival.getTime() - now.getTime()) / MINUTE_MS : null
        const projectedArrivalMinutes = elapsedMinutes + travelEstimate.durationMinutes
        const latenessMinutes =
          minutesUntilTarget === null ? 0 : Math.max(0, projectedArrivalMinutes - minutesUntilTarget)
        const urgencyPenalty =
          minutesUntilTarget === null ? 0 : Math.max(0, Math.min(30, 30 - Math.max(0, minutesUntilTarget))) * 0.35

        return {
          stop,
          travelDistanceMeters: travelEstimate.distanceMeters,
          travelMinutes: travelEstimate.durationMinutes,
          latenessMinutes,
          score: travelEstimate.durationMinutes + latenessMinutes * 6 + urgencyPenalty,
        }
      })
      .sort((left, right) => {
        if (left.score !== right.score) return left.score - right.score
        if (left.latenessMinutes !== right.latenessMinutes) return right.latenessMinutes - left.latenessMinutes
        if (left.travelDistanceMeters !== right.travelDistanceMeters) {
          return left.travelDistanceMeters - right.travelDistanceMeters
        }
        return (left.stop.customerName ?? '').localeCompare(right.stop.customerName ?? '')
      })

    const next = ranked[0]
    const targetArrival = targetArrivalForStop(next.stop, targetDeliveryMinutes)
    elapsedMinutes += next.travelMinutes
    cumulativeDistanceMeters += next.travelDistanceMeters
    totalLatenessMinutes += next.latenessMinutes

    routeStops.push({
      ...next.stop,
      sequence: routeStops.length + 1,
      legDistanceMeters: Math.round(next.travelDistanceMeters),
      legDurationMinutes: Math.round(next.travelMinutes),
      cumulativeDistanceMeters: Math.round(cumulativeDistanceMeters),
      cumulativeDurationMinutes: Math.round(elapsedMinutes),
      estimatedArrivalAt: toIso(new Date(now.getTime() + elapsedMinutes * MINUTE_MS)),
      targetArrivalAt: toIso(targetArrival),
      latenessMinutes: Math.round(next.latenessMinutes),
      isLate: next.latenessMinutes > 0,
    })

    elapsedMinutes += stopServiceMinutes
    currentPoint = next.stop.destination
    currentMatrixIndex = next.stop.matrixIndex
    remaining = remaining.filter((candidate) => candidate.assignmentId !== next.stop.assignmentId)
  }

  missingCoordinateStops
    .sort((left, right) => {
      const leftDate = toDate(left.createdAt)?.getTime() ?? 0
      const rightDate = toDate(right.createdAt)?.getTime() ?? 0
      return leftDate - rightDate
    })
    .forEach((stop) => {
      routeStops.push({
        ...stop,
        sequence: routeStops.length + 1,
        legDistanceMeters: null,
        legDurationMinutes: null,
        cumulativeDistanceMeters: null,
        cumulativeDurationMinutes: null,
        estimatedArrivalAt: null,
        targetArrivalAt: toIso(targetArrivalForStop(stop, targetDeliveryMinutes)),
        latenessMinutes: 0,
        isLate: false,
      })
    })

  return {
    generatedAt,
    origin: normalizedOrigin,
    stopCount: routeStops.length,
    totalDistanceMeters: Math.round(cumulativeDistanceMeters),
    totalDurationMinutes: Math.max(0, Math.round(elapsedMinutes - (routeStops.length ? stopServiceMinutes : 0))),
    totalLatenessMinutes: Math.round(totalLatenessMinutes),
    delayedStopCount: routeStops.filter((stop) => stop.isLate).length,
    nextStopAssignmentId: routeStops[0]?.assignmentId ?? null,
    routingProvider,
    routingMode,
    usesTrafficData,
    pathCoordinates:
      Array.isArray(pathCoordinates) && pathCoordinates.length >= 2
        ? pathCoordinates.filter((point) => hasValidCoordinates(point.latitude, point.longitude))
        : null,
    stops: routeStops,
  }
}

export function optimizeDeliveryRoute({
  origin,
  stops,
  now = new Date(),
  averageSpeedKmh = DEFAULT_DELIVERY_SPEED_KMH,
  targetDeliveryMinutes = DEFAULT_DELIVERY_TARGET_MINUTES,
  stopServiceMinutes = DEFAULT_DELIVERY_STOP_SERVICE_MINUTES,
}: {
  origin?: DeliveryRoutePoint | null
  stops: DeliveryRouteStopInput[]
  now?: Date
  averageSpeedKmh?: number
  targetDeliveryMinutes?: number
  stopServiceMinutes?: number
}): OptimizedDeliveryRoute {
  return optimizeDeliveryRouteCore({
    origin,
    stops,
    now,
    averageSpeedKmh,
    targetDeliveryMinutes,
    stopServiceMinutes,
    routingProvider: 'heuristic',
    routingMode: 'heuristic',
    usesTrafficData: false,
    pathCoordinates: null,
  })
}

export function optimizeDeliveryRouteWithTravelMatrix({
  origin,
  stops,
  now = new Date(),
  averageSpeedKmh = DEFAULT_DELIVERY_SPEED_KMH,
  targetDeliveryMinutes = DEFAULT_DELIVERY_TARGET_MINUTES,
  stopServiceMinutes = DEFAULT_DELIVERY_STOP_SERVICE_MINUTES,
  travelMatrix,
  routingProvider,
  usesTrafficData,
  pathCoordinates = null,
}: {
  origin?: DeliveryRoutePoint | null
  stops: DeliveryRouteStopInput[]
  now?: Date
  averageSpeedKmh?: number
  targetDeliveryMinutes?: number
  stopServiceMinutes?: number
  travelMatrix: DeliveryTravelMatrix
  routingProvider: Exclude<DeliveryRoutingProviderName, 'heuristic'>
  usesTrafficData: boolean
  pathCoordinates?: DeliveryRoutePoint[] | null
}): OptimizedDeliveryRoute {
  return optimizeDeliveryRouteCore({
    origin,
    stops,
    now,
    averageSpeedKmh,
    targetDeliveryMinutes,
    stopServiceMinutes,
    travelMatrix,
    routingProvider,
    routingMode: 'road',
    usesTrafficData,
    pathCoordinates,
  })
}

export const scoreOptimizedDeliveryRoute = (route: OptimizedDeliveryRoute) =>
  route.totalDurationMinutes + route.delayedStopCount * 25 + route.totalLatenessMinutes * 2

import mongoose from 'mongoose'

import { buildDeliveryRoutePlan } from '@/lib/deliveryRoutingService'
import { scoreOptimizedDeliveryRoute, type DeliveryRouteStopInput } from '@/lib/deliveryRouteOptimizer'
import DeliveryAssignment from '@/models/deliveryAssignment.model'
import User from '@/models/user.model'
import { getLiveUserPresence } from '@/lib/socketPresence'

export type DeliveryBoyDoc = {
  _id: mongoose.Types.ObjectId
  name?: string
  mobile?: string
  image?: string
  isOnline?: boolean
  location?: {
    coordinates?: [number, number]
  }
  activeAssignmentCount?: number
  optimizedRouteScore?: number
  optimizedTotalDistanceMeters?: number
  optimizedTotalDurationMinutes?: number
}

export const DELIVERY_BOY_ROLE_QUERY = { $in: ['deliveryboy', 'deliveryBoy'] }
export const DEFAULT_DELIVERY_RADIUS_KM = 10
export const MAX_ACTIVE_DELIVERY_ASSIGNMENTS = 4

export const serializeDeliveryBoy = (
  boy: DeliveryBoyDoc,
  target?: { latitude?: number; longitude?: number },
) => {
  const latitude = Number(boy.location?.coordinates?.[1] ?? 0)
  const longitude = Number(boy.location?.coordinates?.[0] ?? 0)
  const hasCoords = Number.isFinite(latitude) && Number.isFinite(longitude) && (latitude !== 0 || longitude !== 0)
  const distanceMeters =
    target &&
    Number.isFinite(target.latitude) &&
    Number.isFinite(target.longitude) &&
    hasCoords
      ? haversineMeters(target.latitude as number, target.longitude as number, latitude, longitude)
      : null
  return {
    id: String(boy._id),
    name: boy.name ?? 'Delivery Boy',
    mobile: boy.mobile,
    image: boy.image,
    isOnline: Boolean(boy.isOnline),
    activeAssignmentCount: Math.max(0, Number(boy.activeAssignmentCount ?? 0)),
    optimizedRouteScore:
      typeof boy.optimizedRouteScore === 'number' && Number.isFinite(boy.optimizedRouteScore)
        ? Math.round(boy.optimizedRouteScore)
        : undefined,
    optimizedTotalDistanceMeters:
      typeof boy.optimizedTotalDistanceMeters === 'number' && Number.isFinite(boy.optimizedTotalDistanceMeters)
        ? Math.round(boy.optimizedTotalDistanceMeters)
        : undefined,
    optimizedTotalDurationMinutes:
      typeof boy.optimizedTotalDurationMinutes === 'number' && Number.isFinite(boy.optimizedTotalDurationMinutes)
        ? Math.round(boy.optimizedTotalDurationMinutes)
        : undefined,
    latitude,
    longitude,
    distanceMeters,
  }
}

const haversineMeters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const toRad = (value: number) => (value * Math.PI) / 180
  const earthRadius = 6371000
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(earthRadius * c)
}

const hasValidCoordinates = (latitude?: number, longitude?: number) =>
  Number.isFinite(latitude) && Number.isFinite(longitude)

const normalizeRadiusKm = (radiusKm?: number) =>
  typeof radiusKm === 'number' && Number.isFinite(radiusKm) && radiusKm >= 0 ? radiusKm : DEFAULT_DELIVERY_RADIUS_KM

const applyLivePresence = async (docs: DeliveryBoyDoc[]) => {
  const presenceMap = await getLiveUserPresence(docs.map((doc) => String(doc._id)))

  return docs.map((doc) => ({
    ...doc,
    isOnline: presenceMap.has(String(doc._id)) ? Boolean(presenceMap.get(String(doc._id))) : Boolean(doc.isOnline),
  }))
}

const mapWithConcurrency = async <TInput, TOutput>(
  items: TInput[],
  limit: number,
  worker: (item: TInput, index: number) => Promise<TOutput>,
) => {
  const results = new Array<TOutput>(items.length)
  let cursor = 0

  const runners = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (cursor < items.length) {
      const index = cursor
      cursor += 1
      results[index] = await worker(items[index] as TInput, index)
    }
  })

  await Promise.all(runners)
  return results
}

export const getDeliveryBoyLoadMap = async (
  candidateIds: mongoose.Types.ObjectId[],
  excludeAssignmentId?: string | null,
) => {
  if (!candidateIds.length) {
    return new Map<string, number>()
  }

  const query: Record<string, unknown> = {
    assignedTo: { $in: candidateIds },
    status: 'assigned',
  }

  if (excludeAssignmentId && mongoose.Types.ObjectId.isValid(excludeAssignmentId)) {
    query._id = { $ne: new mongoose.Types.ObjectId(excludeAssignmentId) }
  }

  const loadRows = (await DeliveryAssignment.aggregate([
    { $match: query },
    { $group: { _id: '$assignedTo', count: { $sum: 1 } } },
  ])) as Array<{ _id?: mongoose.Types.ObjectId; count?: number }>

  return new Map(
    loadRows
      .filter((row) => row._id)
      .map((row) => [String(row._id), Math.max(0, Number(row.count ?? 0))] as const),
  )
}

const buildRouteStopInput = (assignment: {
  _id?: mongoose.Types.ObjectId
  acceptedAt?: Date
  createdAt?: Date
  order?: {
    _id?: mongoose.Types.ObjectId
    createdAt?: Date
    totalAmount?: number
    items?: Array<{ quantity?: number }>
    address?: {
      fullName?: string
      mobile?: string
      fullAddress?: string
      latitude?: number
      longitude?: number
    }
    store?: {
      name?: string
      storeProfile?: {
        name?: string
      }
    }
  }
}): DeliveryRouteStopInput | null => {
  if (!assignment._id) return null

  const orderId = assignment.order?._id ? String(assignment.order._id) : undefined
  const itemCount = (assignment.order?.items ?? []).reduce((sum, item) => sum + Math.max(1, item.quantity ?? 1), 0)

  return {
    assignmentId: String(assignment._id),
    orderId,
    customerName: assignment.order?.address?.fullName,
    mobile: assignment.order?.address?.mobile,
    fullAddress: assignment.order?.address?.fullAddress,
    storeName: assignment.order?.store?.storeProfile?.name ?? assignment.order?.store?.name,
    itemCount,
    totalAmount: assignment.order?.totalAmount,
    createdAt: assignment.order?.createdAt ?? assignment.createdAt,
    acceptedAt: assignment.acceptedAt ?? assignment.createdAt,
    latitude: assignment.order?.address?.latitude,
    longitude: assignment.order?.address?.longitude,
  }
}

const rankDeliveryBoysByRoute = async ({
  docs,
  latitude,
  longitude,
  routeLatitude,
  routeLongitude,
  excludeAssignmentId,
}: {
  docs: DeliveryBoyDoc[]
  latitude: number
  longitude: number
  routeLatitude?: number
  routeLongitude?: number
  excludeAssignmentId?: string | null
}) => {
  if (!docs.length) {
    return [] as DeliveryBoyDoc[]
  }

  const loadMap = await getDeliveryBoyLoadMap(
    docs.map((doc) => doc._id),
    excludeAssignmentId,
  )
  const availableDocs = docs
    .filter((doc) => (loadMap.get(String(doc._id)) ?? 0) < MAX_ACTIVE_DELIVERY_ASSIGNMENTS)
    .map((doc) => ({
      ...doc,
      activeAssignmentCount: loadMap.get(String(doc._id)) ?? 0,
    }))

  if (!availableDocs.length) {
    return [] as DeliveryBoyDoc[]
  }

  // Candidate ranking prefers road-routing when a provider is configured and
  // falls back to the in-house dispatch heuristic when it is not.
  const activeAssignments = (await DeliveryAssignment.find({
    assignedTo: { $in: availableDocs.map((doc) => doc._id) },
    status: 'assigned',
    ...(excludeAssignmentId && mongoose.Types.ObjectId.isValid(excludeAssignmentId)
      ? { _id: { $ne: new mongoose.Types.ObjectId(excludeAssignmentId) } }
      : {}),
  })
    .select('assignedTo acceptedAt createdAt order')
    .populate({
      path: 'order',
      select: 'createdAt totalAmount items address store',
      populate: [{ path: 'store', select: 'name storeProfile' }],
    })
    .lean()) as Array<{
    _id?: mongoose.Types.ObjectId
    assignedTo?: mongoose.Types.ObjectId
    acceptedAt?: Date
    createdAt?: Date
    order?: {
      _id?: mongoose.Types.ObjectId
      createdAt?: Date
      totalAmount?: number
      items?: Array<{ quantity?: number }>
      address?: {
        fullName?: string
        mobile?: string
        fullAddress?: string
        latitude?: number
        longitude?: number
      }
      store?: {
        name?: string
        storeProfile?: {
          name?: string
        }
      }
    }
  }>

  const activeStopsByDeliveryBoy = new Map<string, DeliveryRouteStopInput[]>()
  activeAssignments.forEach((assignment) => {
    const assignedId = assignment.assignedTo ? String(assignment.assignedTo) : null
    const stop = buildRouteStopInput(assignment)
    if (!assignedId || !stop) return

    const current = activeStopsByDeliveryBoy.get(assignedId) ?? []
    current.push(stop)
    activeStopsByDeliveryBoy.set(assignedId, current)
  })

  const targetStop =
    hasValidCoordinates(routeLatitude, routeLongitude)
      ? ({
          assignmentId: 'candidate-target',
          latitude: routeLatitude,
          longitude: routeLongitude,
        } satisfies DeliveryRouteStopInput)
      : null

  const rankedDocs = await mapWithConcurrency(availableDocs, 4, async (doc) => {
    const origin =
      hasValidCoordinates(doc.location?.coordinates?.[1], doc.location?.coordinates?.[0])
        ? {
            latitude: Number(doc.location?.coordinates?.[1]),
            longitude: Number(doc.location?.coordinates?.[0]),
          }
        : {
            latitude,
            longitude,
          }

    const route = await buildDeliveryRoutePlan({
      origin,
      stops: [...(activeStopsByDeliveryBoy.get(String(doc._id)) ?? []), ...(targetStop ? [targetStop] : [])],
      includePathGeometry: false,
    })

    doc.optimizedRouteScore = scoreOptimizedDeliveryRoute(route)
    doc.optimizedTotalDistanceMeters = route.totalDistanceMeters
    doc.optimizedTotalDurationMinutes = route.totalDurationMinutes

    return doc
  })

  return rankedDocs.sort((left, right) => {
    if ((left.optimizedRouteScore ?? Number.MAX_SAFE_INTEGER) !== (right.optimizedRouteScore ?? Number.MAX_SAFE_INTEGER)) {
      return (left.optimizedRouteScore ?? Number.MAX_SAFE_INTEGER) - (right.optimizedRouteScore ?? Number.MAX_SAFE_INTEGER)
    }

    if ((left.activeAssignmentCount ?? 0) !== (right.activeAssignmentCount ?? 0)) {
      return (left.activeAssignmentCount ?? 0) - (right.activeAssignmentCount ?? 0)
    }

    const leftSerialized = serializeDeliveryBoy(left, {
      latitude: routeLatitude ?? latitude,
      longitude: routeLongitude ?? longitude,
    })
    const rightSerialized = serializeDeliveryBoy(right, {
      latitude: routeLatitude ?? latitude,
      longitude: routeLongitude ?? longitude,
    })
    const leftDistance = leftSerialized.distanceMeters ?? Number.MAX_SAFE_INTEGER
    const rightDistance = rightSerialized.distanceMeters ?? Number.MAX_SAFE_INTEGER
    if (leftDistance !== rightDistance) return leftDistance - rightDistance

    return (left.name ?? '').localeCompare(right.name ?? '')
  })
}

export const getStoreDeliveryZone = async (storeId: string) => {
  const store = (await User.findById(storeId).select('storeProfile').lean()) as
    | {
        storeProfile?: {
          latitude?: number
          longitude?: number
          radiusKm?: number
        }
      }
    | null

  if (!store) {
    return null
  }

  const latitude = Number(store.storeProfile?.latitude)
  const longitude = Number(store.storeProfile?.longitude)

  if (!hasValidCoordinates(latitude, longitude)) {
    return null
  }

  return {
    latitude,
    longitude,
    radiusKm: normalizeRadiusKm(store.storeProfile?.radiusKm),
  }
}

export const findBroadcastDeliveryBoys = async ({
  latitude,
  longitude,
  routeLatitude,
  routeLongitude,
  radiusKm,
  excludeAssignmentId,
}: {
  latitude: number
  longitude: number
  routeLatitude?: number
  routeLongitude?: number
  radiusKm?: number
  excludeAssignmentId?: string | null
}) => {
  if (!hasValidCoordinates(latitude, longitude)) {
    return [] as DeliveryBoyDoc[]
  }

  const deliveryBoys = (await User.find({
    role: DELIVERY_BOY_ROLE_QUERY,
    location: {
      $near: {
        $geometry: {
          type: 'Point',
          coordinates: [longitude, latitude],
        },
        $maxDistance: Math.round(normalizeRadiusKm(radiusKm) * 1000),
      },
    },
  })
    .select('name mobile image isOnline location')
    .lean()) as DeliveryBoyDoc[]

  const onlineDeliveryBoys = await applyLivePresence(deliveryBoys)
  const onlineAvailableDeliveryBoys = onlineDeliveryBoys.filter((doc) => Boolean(doc.isOnline))
  return rankDeliveryBoysByRoute({
    docs: onlineAvailableDeliveryBoys,
    latitude,
    longitude,
    routeLatitude,
    routeLongitude,
    excludeAssignmentId,
  })
}

export const listAssignableDeliveryBoys = async ({
  latitude,
  longitude,
  routeLatitude,
  routeLongitude,
  radiusKm,
  excludeAssignmentId,
}: {
  latitude?: number
  longitude?: number
  routeLatitude?: number
  routeLongitude?: number
  radiusKm?: number
  excludeAssignmentId?: string | null
}) => {
  if (!hasValidCoordinates(latitude, longitude)) {
    return [] as DeliveryBoyDoc[]
  }

  const onlineDeliveryBoys = await findBroadcastDeliveryBoys({
    latitude: latitude as number,
    longitude: longitude as number,
    routeLatitude,
    routeLongitude,
    radiusKm,
    excludeAssignmentId,
  })
  return onlineDeliveryBoys
}

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { buildDeliveryRoutePlan } from '@/lib/deliveryRoutingService'
import type { DeliveryRoutePoint, DeliveryRouteStopInput } from '@/lib/deliveryRouteOptimizer'
import { getLiveUserPresence, resolveLiveOnlineFlag } from '@/lib/socketPresence'
import Order from '@/models/order.model'
import { NextRequest, NextResponse } from 'next/server'

type OrderStatus = 'pending' | 'preparing' | 'packed' | 'out for delivery' | 'delivered' | 'cancelled'
const DELIVERY_LOCATION_FRESHNESS_MS = 2 * 60 * 1000
const DELIVERY_LOCATION_MAX_ACCURACY_METERS = 350

type LeanOrder = {
  _id: unknown
  user?: unknown
  createdAt?: Date
  updatedAt?: Date
  totalAmount?: number
  paymentMethod?: 'cod' | 'online'
  isPaid?: boolean
  status?: OrderStatus
  items?: Array<{
    grocery?: unknown
    name?: string
    price?: string
    unit?: string
    image?: string
    quantity?: number
  }>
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
  store?: {
    name?: string
    storeProfile?: {
      name?: string
    }
  } | null
  assignedDeliveryBoy?: {
    _id?: unknown
    name?: string
    mobile?: string
    image?: string
    isOnline?: boolean
    locationAccuracyMeters?: number
    locationUpdatedAt?: Date
    location?: {
      coordinates?: [number, number]
    }
  } | null
}

const toId = (value: unknown) => {
  if (!value) return null
  if (typeof value === 'string') return value
  if (typeof value === 'object' && value !== null && '_id' in value) {
    const nested = (value as { _id?: unknown })._id
    return nested ? String(nested) : null
  }
  return String(value)
}

const safeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const hasValidCoordinates = (latitude?: number, longitude?: number) =>
  Number.isFinite(latitude) &&
  Number.isFinite(longitude) &&
  !(Math.abs(Number(latitude)) < 0.000001 && Math.abs(Number(longitude)) < 0.000001)

const hasFreshStoredDeliveryLocation = (deliveryBoy?: LeanOrder['assignedDeliveryBoy'] | null) => {
  if (
    !hasValidCoordinates(
      deliveryBoy?.location?.coordinates?.[1],
      deliveryBoy?.location?.coordinates?.[0],
    )
  ) {
    return false
  }

  const updatedAt = deliveryBoy?.locationUpdatedAt ? new Date(deliveryBoy.locationUpdatedAt) : null
  if (!updatedAt || Number.isNaN(updatedAt.getTime())) {
    return false
  }

  if (Date.now() - updatedAt.getTime() > DELIVERY_LOCATION_FRESHNESS_MS) {
    return false
  }

  const accuracyMeters = Number(deliveryBoy?.locationAccuracyMeters)
  if (Number.isFinite(accuracyMeters) && accuracyMeters > DELIVERY_LOCATION_MAX_ACCURACY_METERS) {
    return false
  }

  return true
}

const formatDateTime = (value?: Date) => {
  if (!value) return 'Pending'

  const date = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(value)

  const time = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(value)

  return `${date} • ${time}`
}

const orderNumberFromId = (id: string) => {
  const tail = id.slice(-6)
  const numeric = Number.parseInt(tail, 16)
  const stable = Number.isFinite(numeric) ? numeric % 100000 : 0
  return `#QZ${String(stable).padStart(5, '0')}`
}

export async function GET(
  request: NextRequest,
  {
    params,
  }: {
    params:
      | Promise<{ orderId?: string; orderid?: string }>
      | { orderId?: string; orderid?: string }
  },
) {
  try {
    await connectDB()

    const session = await auth()
    const viewerId = session?.user?.id

    if (!viewerId) {
      return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    }

    const resolvedParams = await params
    const orderId = safeText(resolvedParams?.orderId) || safeText(resolvedParams?.orderid)
    if (!orderId) {
      return NextResponse.json({ message: 'Missing order id' }, { status: 400 })
    }

    const order = (await Order.findById(orderId)
      .populate('assignedDeliveryBoy', 'name mobile image isOnline location locationAccuracyMeters locationUpdatedAt')
      .populate('store', 'name storeProfile')
      .lean()) as LeanOrder | null

    if (!order) {
      return NextResponse.json({ message: 'Order not found' }, { status: 404 })
    }

    const ownerId = toId(order.user)
    const assignedDeliveryBoyId = toId(order.assignedDeliveryBoy?._id)
    const viewerRole = session?.user?.role
    const canAccess =
      viewerRole === 'admin' || viewerId === ownerId || (assignedDeliveryBoyId ? viewerId === assignedDeliveryBoyId : false)

    if (!canAccess) {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 })
    }

    const riderLatitude = Number(request.nextUrl.searchParams.get('riderLatitude'))
    const riderLongitude = Number(request.nextUrl.searchParams.get('riderLongitude'))

    const deliveryBoyLocation: DeliveryRoutePoint | null =
      hasValidCoordinates(riderLatitude, riderLongitude)
        ? {
            latitude: riderLatitude,
            longitude: riderLongitude,
          }
        : hasFreshStoredDeliveryLocation(order.assignedDeliveryBoy)
          ? {
              latitude: Number(order.assignedDeliveryBoy?.location?.coordinates?.[1]),
              longitude: Number(order.assignedDeliveryBoy?.location?.coordinates?.[0]),
            }
          : null

    const customerLocation: DeliveryRoutePoint | null = hasValidCoordinates(
      order.address?.latitude,
      order.address?.longitude,
    )
      ? {
          latitude: Number(order.address?.latitude),
          longitude: Number(order.address?.longitude),
        }
      : null

    const itemCount = (order.items ?? []).reduce((sum, item) => sum + Math.max(1, item?.quantity ?? 1), 0)
    const storeName = safeText(order.store?.storeProfile?.name) || safeText(order.store?.name) || 'Freshiby Store'
    const presenceMap = await getLiveUserPresence(assignedDeliveryBoyId ? [assignedDeliveryBoyId] : [])
    const routePlan =
      customerLocation &&
      (await buildDeliveryRoutePlan({
        origin: deliveryBoyLocation,
        stops: [
          {
            assignmentId: `order:${orderId}`,
            orderId,
            orderNumber: orderNumberFromId(orderId),
            customerName: safeText(order.address?.fullName),
            mobile: safeText(order.address?.mobile),
            fullAddress:
              safeText(order.address?.fullAddress) ||
              [safeText(order.address?.city), safeText(order.address?.state), safeText(order.address?.pincode)]
                .filter(Boolean)
                .join(', '),
            storeName,
            itemCount,
            totalAmount: typeof order.totalAmount === 'number' ? order.totalAmount : 0,
            createdAt: order.createdAt,
            acceptedAt: order.updatedAt,
            latitude: customerLocation.latitude,
            longitude: customerLocation.longitude,
          } satisfies DeliveryRouteStopInput,
        ],
        includePathGeometry: true,
      }))

    const expectedDeliveryDate = order.createdAt ? new Date(order.createdAt.getTime() + 45 * 60 * 1000) : undefined

    return NextResponse.json(
      {
        order: {
          _id: orderId,
          orderNumber: orderNumberFromId(orderId),
          status: order.status,
          paymentMethod: order.paymentMethod,
          isPaid: Boolean(order.isPaid),
          totalAmount: typeof order.totalAmount === 'number' ? order.totalAmount : 0,
          createdAt: order.createdAt?.toISOString() ?? null,
          createdAtLabel: formatDateTime(order.createdAt),
          updatedAt: order.updatedAt?.toISOString() ?? null,
          updatedAtLabel: formatDateTime(order.updatedAt),
          expectedDeliveryLabel: formatDateTime(expectedDeliveryDate),
          itemCount,
          storeName,
          items: (order.items ?? []).map((item) => ({
            groceryId: toId(item?.grocery) ?? undefined,
            name: item?.name,
            price: item?.price,
            unit: item?.unit,
            image: item?.image,
            quantity: item?.quantity,
          })),
          address: {
            fullName: order.address?.fullName,
            mobile: order.address?.mobile,
            city: order.address?.city,
            state: order.address?.state,
            pincode: order.address?.pincode,
            fullAddress: order.address?.fullAddress,
            latitude: order.address?.latitude,
            longitude: order.address?.longitude,
          },
          assignedDeliveryBoy: order.assignedDeliveryBoy
            ? {
                _id: assignedDeliveryBoyId ?? undefined,
                name: order.assignedDeliveryBoy.name,
                mobile: order.assignedDeliveryBoy.mobile,
                image: order.assignedDeliveryBoy.image,
                isOnline: resolveLiveOnlineFlag(
                  assignedDeliveryBoyId,
                  order.assignedDeliveryBoy.isOnline,
                  presenceMap,
                ),
              }
            : null,
          tracking: {
            customerLocation,
            deliveryBoyLocation,
            routePlan,
          },
        },
      },
      { status: 200 },
    )
  } catch (error) {
    return NextResponse.json({ message: `get order by id error ${error}` }, { status: 500 })
  }
}

import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import {
  DELIVERY_BOY_ROLE_QUERY,
  getStoreDeliveryZone,
  listAssignableDeliveryBoys,
  serializeDeliveryBoy,
} from '@/lib/deliveryAssignments'
import { emitOrderRealtime } from '@/lib/emitEventHandler'
import { isAdminOrAbove } from '@/lib/rbac'
import { getLiveUserPresence, resolveLiveOnlineFlag } from '@/lib/socketPresence'
import DeliveryAssignment from '@/models/deliveryAssignment.model'
import Order from '@/models/order.model'
import User from '@/models/user.model'

const buildAssignedDeliveryBoy = (doc: Record<string, unknown> | null, isOnline?: boolean) =>
  doc
    ? {
        _id: doc._id ? String(doc._id) : undefined,
        name: typeof doc.name === 'string' ? doc.name : undefined,
        mobile: typeof doc.mobile === 'string' ? doc.mobile : undefined,
        image: typeof doc.image === 'string' ? doc.image : undefined,
        isOnline,
      }
    : null

async function getAdminOrder(orderId: string, storeId: string) {
  await connectDB()

  const order = await Order.findById(orderId).populate('assignedDeliveryBoy', 'name mobile image isOnline')
  if (!order) {
    return { error: NextResponse.json({ message: 'Order not found' }, { status: 404 }) }
  }

  if (!order.store || String(order.store) !== storeId) {
    return { error: NextResponse.json({ message: 'Forbidden' }, { status: 403 }) }
  }

  return { order }
}

export async function GET(request: NextRequest) {
  try {
    const session = await auth()
    if (!isAdminOrAbove(session?.user?.role)) {
      return NextResponse.json({ message: 'Unauthorized access' }, { status: 403 })
    }

    const storeId = session?.user?.id
    if (!storeId) {
      return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    }

    const orderId = request.nextUrl.searchParams.get('orderId')
    if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
      return NextResponse.json({ message: 'Invalid order id' }, { status: 400 })
    }

    const result = await getAdminOrder(orderId, storeId)
    if ('error' in result) return result.error

    const deliveryZone = await getStoreDeliveryZone(storeId)
    if (!deliveryZone) {
      return NextResponse.json(
        { message: 'Add valid store coordinates in Store Profile before assigning delivery partners.' },
        { status: 400 },
      )
    }

    const { order } = result
    const candidates = await listAssignableDeliveryBoys({
      latitude: deliveryZone.latitude,
      longitude: deliveryZone.longitude,
      routeLatitude: order.address?.latitude,
      routeLongitude: order.address?.longitude,
      radiusKm: deliveryZone.radiusKm,
      excludeAssignmentId: order.assignment ? String(order.assignment) : null,
    })
    const assignedId =
      order.assignedDeliveryBoy && typeof order.assignedDeliveryBoy === 'object' && order.assignedDeliveryBoy._id
        ? String(order.assignedDeliveryBoy._id)
        : null
    const presenceMap = await getLiveUserPresence(assignedId ? [assignedId] : [])
    const assignedDoc =
      order.assignedDeliveryBoy && typeof order.assignedDeliveryBoy === 'object'
        ? (order.assignedDeliveryBoy as Record<string, unknown>)
        : null

    return NextResponse.json(
      {
        assignedDeliveryBoy: buildAssignedDeliveryBoy(
          assignedDoc,
          resolveLiveOnlineFlag(assignedId, assignedDoc?.isOnline, presenceMap),
        ),
        candidates: candidates.map((boy) =>
          serializeDeliveryBoy(boy, {
            latitude: deliveryZone.latitude,
            longitude: deliveryZone.longitude,
          }),
        ),
        radiusKm: deliveryZone.radiusKm,
      },
      { status: 200 },
    )
  } catch (error) {
    return NextResponse.json({ message: `delivery partner lookup error: ${error}` }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!isAdminOrAbove(session?.user?.role)) {
      return NextResponse.json({ message: 'Unauthorized access' }, { status: 403 })
    }

    const storeId = session?.user?.id
    if (!storeId) {
      return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    }

    const payload = await request.json().catch(() => null)
    const orderId = (payload as { orderId?: unknown } | null)?.orderId
    const deliveryBoyId = (payload as { deliveryBoyId?: unknown } | null)?.deliveryBoyId

    if (typeof orderId !== 'string' || !mongoose.Types.ObjectId.isValid(orderId)) {
      return NextResponse.json({ message: 'Invalid order id' }, { status: 400 })
    }

    if (typeof deliveryBoyId !== 'string' || !mongoose.Types.ObjectId.isValid(deliveryBoyId)) {
      return NextResponse.json({ message: 'Invalid delivery boy id' }, { status: 400 })
    }

    const result = await getAdminOrder(orderId, storeId)
    if ('error' in result) return result.error

    const deliveryZone = await getStoreDeliveryZone(storeId)
    if (!deliveryZone) {
      return NextResponse.json(
        { message: 'Add valid store coordinates in Store Profile before assigning delivery partners.' },
        { status: 400 },
      )
    }

    const { order } = result
    if (order.status === 'delivered' || order.status === 'cancelled') {
      return NextResponse.json({ message: 'This order can no longer be assigned.' }, { status: 400 })
    }

    const candidates = await listAssignableDeliveryBoys({
      latitude: deliveryZone.latitude,
      longitude: deliveryZone.longitude,
      routeLatitude: order.address?.latitude,
      routeLongitude: order.address?.longitude,
      radiusKm: deliveryZone.radiusKm,
      excludeAssignmentId: order.assignment ? String(order.assignment) : null,
    })

    const selected = candidates.find((boy) => String(boy._id) === deliveryBoyId)
    if (!selected) {
      const existingUser = await User.findOne({
        _id: new mongoose.Types.ObjectId(deliveryBoyId),
        role: DELIVERY_BOY_ROLE_QUERY,
      })
      if (!existingUser) {
        return NextResponse.json({ message: 'Delivery boy not found.' }, { status: 404 })
      }
      return NextResponse.json(
        { message: 'Selected delivery boy is offline, outside the store radius, or already at active delivery capacity.' },
        { status: 409 },
      )
    }

    const selectedId = new mongoose.Types.ObjectId(deliveryBoyId)
    let assignment = order.assignment ? await DeliveryAssignment.findById(order.assignment) : null
    let previousRecipients: string[] = order.assignedDeliveryBoy ? [String(order.assignedDeliveryBoy)] : []

    if (!assignment) {
      assignment = await DeliveryAssignment.findOne({ order: order._id })
    }

    if (!assignment) {
      assignment = await DeliveryAssignment.create({
        order: order._id,
        brodcastedTo: [selectedId],
        assignedTo: selectedId,
        acceptedAt: new Date(),
        status: 'assigned',
      })
    } else {
      previousRecipients = [
        ...(Array.isArray(assignment.brodcastedTo)
          ? assignment.brodcastedTo.map((id: mongoose.Types.ObjectId) => String(id))
          : []),
        assignment.assignedTo ? String(assignment.assignedTo) : '',
      ].filter(Boolean)

      assignment.brodcastedTo = [selectedId]
      assignment.assignedTo = selectedId
      assignment.acceptedAt = new Date()
      assignment.status = 'assigned'
      await assignment.save()
    }

    order.assignment = assignment._id
    order.assignedDeliveryBoy = selectedId
    if (order.status !== 'delivered' && order.status !== 'cancelled') {
      order.status = 'out for delivery'
    }
    await order.save()

    await emitOrderRealtime({
      orders: [
        {
          _id: order._id,
          user: order.user,
          store: order.store,
          groupId: order.groupId,
          assignment: assignment._id,
          assignedDeliveryBoy: order.assignedDeliveryBoy,
        },
      ],
      deliveryBoyIds: [...previousRecipients, deliveryBoyId],
      reason: 'partner-assigned',
    })

    return NextResponse.json(
      {
        message: 'Delivery partner assigned.',
        assignmentId: String(assignment._id),
        status: order.status,
        assignedDeliveryBoy: serializeDeliveryBoy(selected, {
          latitude: deliveryZone.latitude,
          longitude: deliveryZone.longitude,
        }),
      },
      { status: 200 },
    )
  } catch (error) {
    return NextResponse.json({ message: `assign delivery partner error: ${error}` }, { status: 500 })
  }
}

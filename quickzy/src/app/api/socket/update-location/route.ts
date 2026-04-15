import connectDB from '@/lib/db'
import emitEventHandler from '@/lib/emitEventHandler'
import { REALTIME_EVENTS } from '@/lib/realtimeEvents'
import Order from '@/models/order.model'
import User from '@/models/user.model'
import { NextRequest, NextResponse } from 'next/server'

const toId = (value: unknown) => {
  if (!value) return null
  if (typeof value === 'string') return value
  if (typeof value === 'object' && value !== null && '_id' in value) {
    const nested = (value as { _id?: unknown })._id
    return nested ? String(nested) : null
  }
  return String(value)
}

const uniqueStrings = (values: Array<string | null | undefined>) =>
  Array.from(new Set(values.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)))

export async function POST(request: NextRequest) {
  try {
    await connectDB()

    const { userId, location, accuracyMeters, recordedAt } = await request.json()
    const longitude = Number(location?.coordinates?.[0])
    const latitude = Number(location?.coordinates?.[1])
    const numericAccuracyMeters = Number(accuracyMeters)
    const recordedAtDate = new Date(typeof recordedAt === 'string' ? recordedAt : Date.now())

    if (typeof userId !== 'string' || !userId.trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return NextResponse.json({ message: 'missing userId or valid location coordinates' }, { status: 400 })
    }

    const user = await User.findByIdAndUpdate(
      userId,
      {
        location: {
          type: 'Point',
          coordinates: [longitude, latitude],
        },
        locationAccuracyMeters:
          Number.isFinite(numericAccuracyMeters) && numericAccuracyMeters >= 0 ? numericAccuracyMeters : undefined,
        locationUpdatedAt: Number.isNaN(recordedAtDate.getTime()) ? new Date() : recordedAtDate,
      },
      { new: true },
    ).select('_id')

    if (!user) {
      return NextResponse.json({ message: 'user not found' }, { status: 400 })
    }

    const activeOrders = (await Order.find({
      assignedDeliveryBoy: userId,
      status: { $nin: ['delivered', 'cancelled'] },
    })
      .select('_id user')
      .lean()) as Array<{ _id?: unknown; user?: unknown }>

    const orderIds = uniqueStrings(activeOrders.map((order) => toId(order._id)))
    const rooms = uniqueStrings(activeOrders.map((order) => toId(order.user)).map((id) => (id ? `user:${id}` : null)))

    const realtime = rooms.length
      ? {
          event: REALTIME_EVENTS.deliveryLocationUpdated,
          rooms,
          data: {
            deliveryBoyId: userId,
            orderIds,
            location: {
              latitude,
              longitude,
            },
            accuracyMeters:
              Number.isFinite(numericAccuracyMeters) && numericAccuracyMeters >= 0 ? numericAccuracyMeters : null,
            recordedAt: Number.isNaN(recordedAtDate.getTime())
              ? new Date().toISOString()
              : recordedAtDate.toISOString(),
            emittedAt: new Date().toISOString(),
          },
        }
      : null

    if (realtime) {
      await emitEventHandler({
        event: realtime.event,
        rooms: realtime.rooms,
        data: realtime.data,
      })
    }

    return NextResponse.json(
      {
        message: 'location updated',
        realtime,
      },
      { status: 200 },
    )
  } catch (error) {
    return NextResponse.json({ message: `update location error ${error}` }, { status: 500 })
  }
}

import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { emitOrderRealtime } from '@/lib/emitEventHandler'
import Order from '@/models/order.model'
import Grocery from '@/models/grocery.model'

/**
 * POST /api/user/cancel-order
 * Allows a customer to cancel their order ONLY if status is "pending" or "preparing".
 * Once the order is "packed" or beyond, cancellation is not allowed.
 * Restores stock for cancelled items.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : ''

    if (!orderId) {
      return NextResponse.json({ message: 'Order ID is required' }, { status: 400 })
    }

    await connectDB()

    const order = await Order.findById(orderId).lean() as Record<string, unknown> | null
    if (!order) {
      return NextResponse.json({ message: 'Order not found' }, { status: 404 })
    }

    if (String(order.user) !== session.user.id) {
      return NextResponse.json({ message: 'You can only cancel your own orders' }, { status: 403 })
    }

    const status = String(order.status ?? '')
    const cancellableStatuses = ['pending', 'preparing']

    if (!cancellableStatuses.includes(status)) {
      return NextResponse.json(
        { message: `Order cannot be cancelled at "${status}" stage. Cancellation is only allowed before packing.` },
        { status: 400 },
      )
    }

    // Cancel the order
    await Order.findByIdAndUpdate(orderId, { $set: { status: 'cancelled' } })

    // Restore stock for each item
    const items = (order.items ?? []) as Array<{ grocery?: unknown; quantity?: number }>
    for (const item of items) {
      if (item.grocery && typeof item.quantity === 'number') {
        try {
          await Grocery.updateOne(
            { _id: item.grocery },
            { $inc: { stock: item.quantity } },
          )
        } catch {
          // Non-blocking: stock restore failure shouldn't break cancellation
        }
      }
    }

    // Emit realtime event so admin and user dashboards update
    try {
      await emitOrderRealtime({
        orders: [{ ...order, _id: orderId, status: 'cancelled' }],
        reason: 'order-cancelled',
      })
    } catch {
      // Non-blocking
    }

    return NextResponse.json({ message: 'Order cancelled successfully. Stock has been restored.' })
  } catch (error) {
    console.error('[cancel-order] Error:', error)
    return NextResponse.json({ message: 'Failed to cancel order' }, { status: 500 })
  }
}

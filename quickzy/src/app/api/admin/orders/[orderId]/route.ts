import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { createSellerEarningsForOrderIds } from '@/lib/marketplace/earnings'
import { activateT2Hold, recordStripeEscrow } from '@/lib/stripe/escrow'
import { isAdminOrAbove } from '@/lib/rbac'
import Order from '@/models/order.model'

const ALLOWED_STATUSES = [
  'pending',
  'preparing',
  'packed',
  'out for delivery',
  'delivered',
  'cancelled',
] as const

type AllowedStatus = (typeof ALLOWED_STATUSES)[number]

const isAllowedStatus = (value: unknown): value is AllowedStatus =>
  typeof value === 'string' && (ALLOWED_STATUSES as readonly string[]).includes(value)

export async function PATCH(request: NextRequest, context: { params: Promise<{ orderId: string }> }) {
  try {
    const session = await auth()
    if (!isAdminOrAbove(session?.user?.role)) {
      return NextResponse.json({ message: 'Unauthorized access' }, { status: 403 })
    }

    const storeId = session?.user?.id
    if (!storeId) {
      return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    }

    const { orderId } = await context.params
    if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
      return NextResponse.json({ message: 'Invalid order id' }, { status: 400 })
    }

    const payload = await request.json().catch(() => null)
    const nextStatus = (payload as { status?: unknown } | null)?.status

    if (!isAllowedStatus(nextStatus)) {
      return NextResponse.json({ message: 'Invalid status' }, { status: 400 })
    }

    await connectDB()

    const order = await Order.findById(orderId)
    if (!order) {
      return NextResponse.json({ message: 'Order not found' }, { status: 404 })
    }

    if (!order.store || String(order.store) !== storeId) {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 })
    }

    const current = String(order.status ?? 'pending')
    if (current === 'delivered' && nextStatus !== 'delivered') {
      return NextResponse.json({ message: 'Delivered orders cannot be modified' }, { status: 400 })
    }
    if (current === 'cancelled' && nextStatus !== 'cancelled') {
      return NextResponse.json({ message: 'Cancelled orders cannot be modified' }, { status: 400 })
    }
    if (current === 'delivered' && nextStatus === 'cancelled') {
      return NextResponse.json({ message: 'Delivered orders cannot be cancelled' }, { status: 400 })
    }

    order.status = nextStatus
    if (nextStatus === 'delivered' && order.paymentMethod === 'cod' && !order.isPaid) {
      order.isPaid = true
    }
    if (nextStatus === 'delivered' && !order.deliveryAt) {
      order.deliveryAt = new Date()
    }
    await order.save()

    if (nextStatus === 'delivered' && order.isPaid) {
      await createSellerEarningsForOrderIds([orderId])

      // ── Activate T+2 hold in escrow ledger ──
      // For online payments: escrow was created at checkout, now starts T+2 countdown
      await activateT2Hold(orderId).catch((err: unknown) =>
        console.error(`[order-update] T2 hold activation failed for ${orderId}:`, err),
      )
    }

    // ── COD orders: create escrow entry on delivery (payment happens at door) ──
    if (nextStatus === 'delivered' && order.paymentMethod === 'cod') {
      await recordStripeEscrow({
        stripeSessionId: `COD_${orderId}_${Date.now()}`,
        stripePaymentIntentId: undefined,
        orderIds: [orderId],
      }).catch((err: unknown) =>
        console.error(`[order-update] COD escrow creation failed for ${orderId}:`, err),
      )

      // Immediately activate T+2 since COD is paid on delivery
      await activateT2Hold(orderId).catch((err: unknown) =>
        console.error(`[order-update] COD T2 hold failed for ${orderId}:`, err),
      )
    }

    return NextResponse.json(order, { status: 200 })
  } catch (error) {
    return NextResponse.json({ message: `update order error: ${error}` }, { status: 500 })
  }
}

import mongoose from 'mongoose'
import Stripe from 'stripe'
import { NextRequest, NextResponse } from 'next/server'

import connectDB from '@/lib/db'
import { emitOrderRealtime } from '@/lib/emitEventHandler'
import { createSellerEarningsForGroup, createSellerEarningsForOrderIds } from '@/lib/marketplace/earnings'
import Order from '@/models/order.model'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)

const asValidObjectIds = (value: unknown) => {
  if (!Array.isArray(value)) return []
  return value
    .map((x) => (typeof x === 'string' ? x : ''))
    .filter((x) => mongoose.Types.ObjectId.isValid(x))
}

export async function POST(request: NextRequest) {
  const sig = request.headers.get('stripe-signature')
  if (!sig) {
    return NextResponse.json({ message: 'Missing stripe-signature header' }, { status: 400 })
  }

  const rawBody = await request.text()

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(rawBody, sig, process.env.STRIPE_WEBHOOK_SECRET!)
  } catch (error) {
    console.error('stripe webhook signature verification failed', error)
    return NextResponse.json({ message: 'Invalid signature' }, { status: 400 })
  }

  if (event.type !== 'checkout.session.completed') {
    return NextResponse.json({ received: true }, { status: 200 })
  }

  const session = event.data.object as Stripe.Checkout.Session
  const metadata = session.metadata ?? {}

  const orderId = typeof metadata.orderId === 'string' ? metadata.orderId : null
  const groupId = typeof metadata.groupId === 'string' ? metadata.groupId : null
  const orderIdsRaw = typeof metadata.orderIds === 'string' ? metadata.orderIds : null

  try {
    await connectDB()

    if (orderIdsRaw) {
      let parsed: unknown = null
      try {
        parsed = JSON.parse(orderIdsRaw)
      } catch {
        parsed = null
      }

      const ids = asValidObjectIds(parsed)
      if (ids.length) {
        await Order.updateMany({ _id: { $in: ids } }, { $set: { isPaid: true } })
        const updatedOrders = await Order.find({ _id: { $in: ids } })
          .select('_id user store groupId assignment assignedDeliveryBoy')
          .lean()
        await createSellerEarningsForOrderIds(ids)
        await emitOrderRealtime({ orders: updatedOrders, reason: 'payment-confirmed' })
        return NextResponse.json({ received: true }, { status: 200 })
      }
    }

    if (groupId && mongoose.Types.ObjectId.isValid(groupId)) {
      await Order.updateMany({ groupId }, { $set: { isPaid: true } })
      const updatedOrders = await Order.find({ groupId })
        .select('_id user store groupId assignment assignedDeliveryBoy')
        .lean()
      await createSellerEarningsForGroup(groupId)
      await emitOrderRealtime({ orders: updatedOrders, reason: 'payment-confirmed' })
      return NextResponse.json({ received: true }, { status: 200 })
    }

    if (orderId && mongoose.Types.ObjectId.isValid(orderId)) {
      await Order.findByIdAndUpdate(orderId, { $set: { isPaid: true } })
      const updatedOrder = await Order.findById(orderId)
        .select('_id user store groupId assignment assignedDeliveryBoy')
        .lean()
      await createSellerEarningsForOrderIds([orderId])
      await emitOrderRealtime({ orders: updatedOrder ? [updatedOrder] : [], reason: 'payment-confirmed' })
      return NextResponse.json({ received: true }, { status: 200 })
    }

    return NextResponse.json({ received: true }, { status: 200 })
  } catch (error) {
    console.error('stripe webhook handler error', error)
    return NextResponse.json({ message: 'Webhook handler failed' }, { status: 500 })
  }
}

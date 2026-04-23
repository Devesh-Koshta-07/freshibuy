import mongoose from 'mongoose'
import Stripe from 'stripe'
import { NextRequest, NextResponse } from 'next/server'

import connectDB from '@/lib/db'
import { emitOrderRealtime } from '@/lib/emitEventHandler'
import { notify } from '@/lib/notifier'
import { createSellerEarningsForGroup, createSellerEarningsForOrderIds } from '@/lib/marketplace/earnings'
import { recordStripeEscrow } from '@/lib/stripe/escrow'
import DemandPreorder from '@/models/demandPreorder.model'
import DemandRequest from '@/models/demandRequest.model'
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

  try {
    await connectDB()

    switch (event.type) {
      // ── Payment successful ──
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        const metadata = session.metadata ?? {}
        const paymentIntentId = typeof session.payment_intent === 'string'
          ? session.payment_intent
          : undefined

        const orderId = typeof metadata.orderId === 'string' ? metadata.orderId : null
        const groupId = typeof metadata.groupId === 'string' ? metadata.groupId : null
        const orderIdsRaw = typeof metadata.orderIds === 'string' ? metadata.orderIds : null
        const metadataType = typeof metadata.type === 'string' ? metadata.type : null

        // ── Handle demand lock-in payments ──
        if (metadataType === 'demand_lockin') {
          const requestId = typeof metadata.requestId === 'string' ? metadata.requestId : null
          const userId = typeof metadata.userId === 'string' ? metadata.userId : null
          const amount = Number(metadata.amount ?? 0)

          if (requestId && userId && mongoose.Types.ObjectId.isValid(requestId) && mongoose.Types.ObjectId.isValid(userId)) {
            const demandRequest = await DemandRequest.findById(requestId).select('productName preorderCount').lean()
            const existing = await DemandPreorder.findOne({ request: requestId, user: userId })

            if (existing) {
              await DemandPreorder.updateOne(
                { _id: existing._id },
                {
                  $set: {
                    status: 'locked_in',
                    amountPaid: Math.max(0, amount),
                    stripeSessionId: session.id,
                    stripePaymentIntentId: paymentIntentId,
                  },
                },
              )
            } else {
              await DemandPreorder.create({
                request: requestId,
                user: userId,
                status: 'locked_in',
                amountPaid: Math.max(0, amount),
                stripeSessionId: session.id,
                stripePaymentIntentId: paymentIntentId,
              })
              await DemandRequest.updateOne({ _id: requestId }, { $inc: { preorderCount: 1 } })
            }

            await notify({
              userId,
              type: 'preorder_lockin',
              title: 'Lock-in fee confirmed',
              message: `Your preorder lock-in for "${demandRequest?.productName ?? 'this request'}" is active now.`,
              href: `/demand/${requestId}`,
            }).catch(() => {})
          }

          return NextResponse.json({ received: true }, { status: 200 })
        }

        // ── Handle order payments ──
        // Process by orderIds array (multi-store checkout)
        if (orderIdsRaw) {
          let parsed: unknown = null
          try { parsed = JSON.parse(orderIdsRaw) } catch { parsed = null }

          const ids = asValidObjectIds(parsed)
          if (ids.length) {
            await Order.updateMany({ _id: { $in: ids } }, { $set: { isPaid: true } })
            const updatedOrders = await Order.find({ _id: { $in: ids } })
              .select('_id user store groupId assignment assignedDeliveryBoy')
              .lean()

            // Create seller earnings
            await createSellerEarningsForOrderIds(ids)

            // Record in escrow ledger with full commission calculation
            await recordStripeEscrow({
              stripeSessionId: session.id,
              stripePaymentIntentId: paymentIntentId,
              orderIds: ids,
            }).catch((err) => console.error('[webhook] escrow recording failed:', err))

            await emitOrderRealtime({ orders: updatedOrders, reason: 'payment-confirmed' })
            return NextResponse.json({ received: true }, { status: 200 })
          }
        }

        // Process by groupId
        if (groupId && mongoose.Types.ObjectId.isValid(groupId)) {
          await Order.updateMany({ groupId }, { $set: { isPaid: true } })
          const updatedOrders = await Order.find({ groupId })
            .select('_id user store groupId assignment assignedDeliveryBoy')
            .lean()

          await createSellerEarningsForGroup(groupId)
          await recordStripeEscrow({
            stripeSessionId: session.id,
            stripePaymentIntentId: paymentIntentId,
            groupId,
          }).catch((err) => console.error('[webhook] escrow recording failed:', err))

          await emitOrderRealtime({ orders: updatedOrders, reason: 'payment-confirmed' })
          return NextResponse.json({ received: true }, { status: 200 })
        }

        // Process single orderId
        if (orderId && mongoose.Types.ObjectId.isValid(orderId)) {
          await Order.findByIdAndUpdate(orderId, { $set: { isPaid: true } })
          const updatedOrder = await Order.findById(orderId)
            .select('_id user store groupId assignment assignedDeliveryBoy')
            .lean()

          await createSellerEarningsForOrderIds([orderId])
          await recordStripeEscrow({
            stripeSessionId: session.id,
            stripePaymentIntentId: paymentIntentId,
            orderIds: [orderId],
          }).catch((err) => console.error('[webhook] escrow recording failed:', err))

          await emitOrderRealtime({ orders: updatedOrder ? [updatedOrder] : [], reason: 'payment-confirmed' })
          return NextResponse.json({ received: true }, { status: 200 })
        }

        break
      }

      // ── Payment failed ──
      case 'payment_intent.payment_failed': {
        const intent = event.data.object as Stripe.PaymentIntent
        const failedOrderId = intent.metadata?.orderId

        if (failedOrderId && mongoose.Types.ObjectId.isValid(failedOrderId)) {
          await Order.findByIdAndUpdate(failedOrderId, {
            $set: { isPaid: false },
          })

          // Notify user
          const order = await Order.findById(failedOrderId).select('user').lean() as { user?: mongoose.Types.ObjectId } | null
          if (order?.user) {
            await notify({
              userId: String(order.user),
              type: 'payment_failed',
              title: '❌ Payment Failed',
              message: `Your payment for order #${failedOrderId.slice(-6)} failed. Please try again.`,
              href: '/user/orders',
            }).catch(() => {})
          }

          console.log(`[webhook] Payment failed for order ${failedOrderId}`)
        }
        break
      }

      // ── Refund processed ──
      case 'charge.refunded': {
        const charge = event.data.object as Stripe.Charge
        const refundOrderId = charge.metadata?.orderId
        const refundAmount = (charge.amount_refunded ?? 0) / 100

        if (refundOrderId && mongoose.Types.ObjectId.isValid(refundOrderId)) {
          // Update escrow ledger
          const EscrowLedger = (await import('@/models/escrowLedger.model')).default
          await EscrowLedger.findOneAndUpdate(
            { order: refundOrderId, status: { $in: ['captured', 'hold'] } },
            {
              $set: {
                status: 'refunded',
                refundAmount,
                refundedAt: new Date(),
                storeDebitedForRefund: true,
                transferId: charge.id,
              },
            },
          )

          await Order.findByIdAndUpdate(refundOrderId, {
            $set: { status: 'cancelled' },
          })

          console.log(`[webhook] Refund of ₹${refundAmount} for order ${refundOrderId}`)
        }
        break
      }

      // ── Stripe Connect account updated ──
      case 'account.updated': {
        const account = event.data.object as Stripe.Account
        const freshibyUserId = account.metadata?.freshiby_user_id

        if (freshibyUserId && mongoose.Types.ObjectId.isValid(freshibyUserId)) {
          // Update user record with latest account status
          const { default: User } = await import('@/models/user.model')
          await User.findByIdAndUpdate(freshibyUserId, {
            $set: {
              'stripeConnectStatus': {
                payoutsEnabled: account.payouts_enabled,
                chargesEnabled: account.charges_enabled,
                detailsSubmitted: account.details_submitted,
                updatedAt: new Date(),
              },
            },
          })

          if (account.payouts_enabled && account.details_submitted) {
            await notify({
              userId: freshibyUserId,
              type: 'stripe_connected',
              title: '✅ Bank Account Connected',
              message: 'Your bank account is now connected. Payouts will be transferred automatically after T+2 settlement.',
              href: '/admin/store-profile',
            }).catch(() => {})
          }
        }
        break
      }

      default:
        console.log(`[webhook] Unhandled event: ${event.type}`)
    }

    return NextResponse.json({ received: true }, { status: 200 })
  } catch (error) {
    console.error('stripe webhook handler error', error)
    return NextResponse.json({ message: 'Webhook handler failed' }, { status: 500 })
  }
}

import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import connectDB from '@/lib/db'
import EscrowLedger from '@/models/escrowLedger.model'
import Order from '@/models/order.model'
import PlatformNotification from '@/models/platformNotification.model'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '', {
  apiVersion: '2024-04-10' as Stripe.LatestApiVersion,
})

const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || ''

/**
 * POST /api/payment/capture-webhook
 * Stripe webhook handler for payment events.
 * Creates escrow_ledger records and updates order payment status.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.text()
    const sig = request.headers.get('stripe-signature')

    if (!sig) {
      return NextResponse.json({ message: 'Missing Stripe signature' }, { status: 400 })
    }

    let event: Stripe.Event
    try {
      event = stripe.webhooks.constructEvent(body, sig, WEBHOOK_SECRET)
    } catch (err) {
      console.error('[capture-webhook] Signature verification failed:', err)
      return NextResponse.json({ message: 'Invalid signature' }, { status: 400 })
    }

    await connectDB()

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        const orderId = session.metadata?.orderId
        const storeId = session.metadata?.storeId
        const amountTotal = (session.amount_total ?? 0) / 100 // Convert from paise

        if (!orderId) {
          console.warn('[capture-webhook] No orderId in session metadata')
          break
        }

        // Update order payment status
        await Order.findByIdAndUpdate(orderId, {
          paymentStatus: 'paid',
          'paymentDetails.stripeSessionId': session.id,
          'paymentDetails.paymentIntentId': session.payment_intent,
        })

        // Calculate commission (default 10%, category-based rates from platform settings)
        const order = await Order.findById(orderId).lean()
        const commissionRate = 0.1 // TODO: fetch from platform settings per category
        const platformCommission = Math.round(amountTotal * commissionRate * 100) / 100
        const sellerAmount = amountTotal - platformCommission

        // Create escrow ledger entry
        await EscrowLedger.create({
          order: orderId,
          store: storeId || order?.storeId,
          type: 'capture',
          grossAmount: amountTotal,
          platformCommission,
          sellerAmount,
          status: 'PENDING',
          holdUntil: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000), // T+2 hold
          stripePaymentIntentId: session.payment_intent as string,
          metadata: {
            sessionId: session.id,
            customerEmail: session.customer_email,
          },
        })

        // Create notification for store owner
        if (storeId || order?.storeId) {
          await PlatformNotification.create({
            recipientType: 'store',
            recipient: storeId || order?.storeId,
            title: 'Payment Captured',
            message: `₹${amountTotal} captured for order #${orderId.toString().slice(-6)}. Settlement in T+2.`,
            type: 'payment',
            data: { orderId, amount: amountTotal },
          })
        }

        console.log(`[capture-webhook] Escrow created for order ${orderId}: ₹${amountTotal}`)
        break
      }

      case 'payment_intent.payment_failed': {
        const intent = event.data.object as Stripe.PaymentIntent
        const orderId = intent.metadata?.orderId

        if (orderId) {
          await Order.findByIdAndUpdate(orderId, {
            paymentStatus: 'failed',
            'paymentDetails.failureMessage': intent.last_payment_error?.message,
          })
          console.log(`[capture-webhook] Payment failed for order ${orderId}`)
        }
        break
      }

      case 'charge.refunded': {
        const charge = event.data.object as Stripe.Charge
        const orderId = charge.metadata?.orderId
        const refundAmount = (charge.amount_refunded ?? 0) / 100

        if (orderId) {
          // Update escrow ledger
          await EscrowLedger.findOneAndUpdate(
            { order: orderId, type: 'capture' },
            {
              $push: {
                refunds: {
                  amount: refundAmount,
                  refundedAt: new Date(),
                  chargeId: charge.id,
                },
              },
            },
          )

          await Order.findByIdAndUpdate(orderId, {
            paymentStatus: 'refunded',
          })

          console.log(`[capture-webhook] Refund of ₹${refundAmount} for order ${orderId}`)
        }
        break
      }

      default:
        // Unhandled event type — just acknowledge
        console.log(`[capture-webhook] Unhandled event: ${event.type}`)
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('[capture-webhook] Error:', error)
    return NextResponse.json(
      { message: `Webhook error: ${error}` },
      { status: 500 },
    )
  }
}

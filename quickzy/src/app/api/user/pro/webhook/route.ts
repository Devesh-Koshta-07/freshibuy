import Stripe from 'stripe'
import { NextRequest, NextResponse } from 'next/server'

import connectDB from '@/lib/db'
import { notify } from '@/lib/notifier'
import CreditWallet, { type ICreditTransaction } from '@/models/creditWallet.model'
import User from '@/models/user.model'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)

/**
 * POST /api/user/pro/webhook
 * Stripe webhook for Pro subscription payments.
 */
export async function POST(request: NextRequest) {
  const sig = request.headers.get('stripe-signature')
  if (!sig) {
    return NextResponse.json({ message: 'Missing stripe-signature' }, { status: 400 })
  }

  const rawBody = await request.text()
  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      sig,
      process.env.STRIPE_PRO_WEBHOOK_SECRET || process.env.STRIPE_WEBHOOK_SECRET!,
    )
  } catch (error) {
    console.error('[pro/webhook] Signature verification failed:', error)
    return NextResponse.json({ message: 'Invalid signature' }, { status: 400 })
  }

  if (event.type !== 'checkout.session.completed') {
    return NextResponse.json({ received: true })
  }

  const session = event.data.object as Stripe.Checkout.Session
  const metadata = session.metadata ?? {}

  if (metadata.type !== 'pro_subscription') {
    return NextResponse.json({ received: true })
  }

  const userId = metadata.userId
  if (!userId) {
    return NextResponse.json({ received: true })
  }

  try {
    await connectDB()

    let startDate = new Date()
    let endDate = new Date(startDate.getTime() + 30 * 24 * 60 * 60 * 1000)
    let subscriptionId: string | null = null

    if (typeof session.subscription === 'string' && session.subscription) {
      const subscription = await stripe.subscriptions.retrieve(session.subscription)
      subscriptionId = subscription.id
      const periodEnd = subscription.items.data.reduce<number | null>((latest, item) => {
        const next = item.current_period_end
        if (!Number.isFinite(next)) return latest
        return latest === null ? next : Math.max(latest, next)
      }, null)
      if (periodEnd) {
        startDate = new Date(subscription.created * 1000)
        endDate = new Date(periodEnd * 1000)
      }
    }

    // Determine tier from metadata
    const tier = metadata.tier || 'monthly'
    const tierAmounts: Record<string, number> = { monthly: 99, quarterly: 249, annual: 499 }
    const revenueAmount = tierAmounts[tier] || 99

    await User.findByIdAndUpdate(userId, {
      $set: {
        'proSubscription.active': true,
        'proSubscription.startDate': startDate,
        'proSubscription.endDate': endDate,
        'proSubscription.creditMultiplier': 2,
        'proSubscription.stripeSessionId': session.id,
        'proSubscription.stripeSubscriptionId': subscriptionId,
        'proSubscription.tier': tier,
      },
    })

    // Credit the superadmin with the Pro subscription revenue
    try {
      const superadmin = await User.findOne({ role: 'superadmin' }).select('_id').lean()
      if (superadmin) {
        await CreditWallet.findOneAndUpdate(
          { user: superadmin._id },
          {
            $inc: { balance: revenueAmount },
            $push: {
              transactions: {
                type: 'credit',
                amount: revenueAmount,
                reason: `Pro subscription revenue (${tier}) from user ${userId}`,
                createdAt: new Date(),
                expiresAt: null,
              },
            },
          },
          { upsert: true, new: true },
        )
      }
    } catch (revenueError) {
      console.error('[pro/webhook] Failed to credit superadmin:', revenueError)
      // Don't fail the webhook — the user's Pro was already activated
    }

    const bonusAmount = 50
    const existingWallet = await CreditWallet.findOne({ user: userId }).lean()
    const alreadyAwardedWelcomeBonus = Boolean(
      existingWallet?.transactions?.some(
        (transaction: ICreditTransaction) =>
          transaction.reason === 'Pro subscription welcome bonus',
      ),
    )

    if (!alreadyAwardedWelcomeBonus) {
      await CreditWallet.findOneAndUpdate(
        { user: userId },
        {
          $inc: { balance: bonusAmount },
          $push: {
            transactions: {
              type: 'credit',
              amount: bonusAmount,
              reason: 'Pro subscription welcome bonus',
              createdAt: new Date(),
              expiresAt: null,
            },
          },
        },
        { upsert: true, new: true },
      )
    }

    await notify({
      userId,
      type: 'subscription',
      title: 'Welcome to Freshiby Pro',
      message: `Your Pro membership is active until ${endDate.toLocaleDateString('en-IN')}. Subscriber perks and 2x rewards are now unlocked.`,
      href: '/pro',
    })

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('[pro/webhook] Error activating Pro:', error)
    return NextResponse.json({ message: 'Webhook handler failed' }, { status: 500 })
  }
}

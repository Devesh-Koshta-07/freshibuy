import Stripe from 'stripe'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import User from '@/models/user.model'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)

/**
 * Tier configuration — prices, Stripe intervals, and durations.
 * Must stay in sync with the frontend TIERS constant in /pro/page.tsx.
 */
const TIER_CONFIG = {
  monthly: {
    amount: 9900, // ₹99 in paisa
    interval: 'month' as const,
    intervalCount: 1,
    durationDays: 30,
    label: 'Freshiby Pro — Monthly',
  },
  quarterly: {
    amount: 24900, // ₹249 in paisa
    interval: 'month' as const,
    intervalCount: 3,
    durationDays: 90,
    label: 'Freshiby Pro — Quarterly',
  },
  annual: {
    amount: 49900, // ₹499 in paisa
    interval: 'year' as const,
    intervalCount: 1,
    durationDays: 365,
    label: 'Freshiby Pro — Annual',
  },
} as const

type TierKey = keyof typeof TIER_CONFIG

/**
 * POST /api/user/pro/subscribe
 * Creates a Stripe subscription checkout session for the selected tier.
 * Body: { tier: 'monthly' | 'quarterly' | 'annual' }
 *
 * GET /api/user/pro/subscribe
 * Returns current Pro status.
 */
export async function POST(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    }

    const user = await User.findById(session.user.id)
    if (!user) {
      return NextResponse.json({ message: 'User not found.' }, { status: 404 })
    }

    if (
      user.proSubscription?.active &&
      user.proSubscription.endDate &&
      new Date(user.proSubscription.endDate).getTime() > Date.now()
    ) {
      return NextResponse.json(
        {
          message: 'Already a Pro member.',
          pro: {
            active: true,
            startDate: user.proSubscription.startDate,
            endDate: user.proSubscription.endDate,
            creditMultiplier: user.proSubscription.creditMultiplier || 2,
            tier: (user.proSubscription as any /* eslint-disable-line @typescript-eslint/no-explicit-any */).tier || 'monthly',
          },
        },
        { status: 200 },
      )
    }

    // Parse tier from body (default to monthly for backward compat)
    let tier: TierKey = 'monthly'
    try {
      const body = await request.json()
      if (body.tier && body.tier in TIER_CONFIG) {
        tier = body.tier as TierKey
      }
    } catch {
      // Body missing or invalid — default to monthly
    }

    const config = TIER_CONFIG[tier]

    const origin = request.nextUrl.origin
    const stripeSession = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'subscription',
      customer_email: session.user.email ?? undefined,
      success_url: `${origin}/pro/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/pro`,
      line_items: [
        {
          price_data: {
            currency: 'inr',
            recurring: {
              interval: config.interval,
              interval_count: config.intervalCount,
            },
            product_data: {
              name: config.label,
              description:
                '2x reward credits, no expiry on earned credits, early trending access, and subscriber perks.',
            },
            unit_amount: config.amount,
          },
          quantity: 1,
        },
      ],
      metadata: {
        userId: session.user.id,
        type: 'pro_subscription',
        tier,
      },
      subscription_data: {
        metadata: {
          userId: session.user.id,
          type: 'pro_subscription',
          tier,
        },
      },
      allow_promotion_codes: true,
    })

    return NextResponse.json({ url: stripeSession.url })
  } catch (error) {
    console.error('[pro/subscribe] POST error:', error)
    return NextResponse.json(
      { message: `Error creating subscription: ${error}` },
      { status: 500 },
    )
  }
}

export async function GET() {
  try {
    await connectDB()
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    }

    const user = await User.findById(session.user.id).select('proSubscription').lean()
    if (!user) {
      return NextResponse.json({ message: 'User not found.' }, { status: 404 })
    }

    const pro = user.proSubscription
    const isActive = Boolean(pro?.active) && Boolean(pro?.endDate) && new Date(pro?.endDate as string | number | Date).getTime() > Date.now()

    return NextResponse.json({
      isPro: isActive,
      pro: isActive
        ? {
            startDate: pro?.startDate,
            endDate: pro?.endDate,
            creditMultiplier: pro?.creditMultiplier || 2,
            tier: (pro as any /* eslint-disable-line @typescript-eslint/no-explicit-any */)?.tier || 'monthly',
            stripeSubscriptionId: pro?.stripeSubscriptionId || null,
          }
        : null,
    })
  } catch (error) {
    console.error('[pro/subscribe] GET error:', error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}

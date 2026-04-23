import mongoose from 'mongoose'
import Stripe from 'stripe'
import { NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { hasRole, ROLES, type Role } from '@/lib/rbac'
import { checkRateLimit } from '@/lib/rateLimit'
import DemandPreorder from '@/models/demandPreorder.model'
import DemandRequest from '@/models/demandRequest.model'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)
const ALLOWED: readonly Role[] = [ROLES.USER, ROLES.ADMIN, ROLES.MODERATOR, ROLES.SUPERADMIN]

const resolveLockFee = (demandRequest: {
  priceRange?: { min?: number; max?: number }
  category?: string
}) => {
  const min = Number(demandRequest.priceRange?.min ?? 0)
  const max = Number(demandRequest.priceRange?.max ?? 0)
  const midpoint = min && max ? (min + max) / 2 : max || min || 299
  const categoryRate = demandRequest.category === 'Electronics / Accessories' ? 0.05 : 0.03
  return Math.max(19, Math.min(149, Math.round(midpoint * categoryRate)))
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ requestId: string }> },
) {
  try {
    const { requestId } = await params

    if (!requestId || !mongoose.Types.ObjectId.isValid(requestId)) {
      return NextResponse.json({ message: 'Invalid request ID' }, { status: 400 })
    }

    await connectDB()
    const session = await auth()
    if (!session?.user?.id || !hasRole(session.user.role, ALLOWED)) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 403 })
    }

    const rl = checkRateLimit(`demand-preorder:${session.user.id}`, {
      maxRequests: 30,
      windowMs: 60 * 60 * 1000,
    })
    if (!rl.allowed) {
      return NextResponse.json(
        { message: 'Pre-order rate limit exceeded. Max 30/hour.', resetMs: rl.resetMs },
        { status: 429 },
      )
    }

    const demandReq = await DemandRequest.findById(requestId)
    if (!demandReq) {
      return NextResponse.json({ message: 'Demand request not found' }, { status: 404 })
    }

    const payload = await request
      .json()
      .catch(() => ({}) as { mode?: 'interest' | 'checkout' })
    const mode = payload.mode === 'checkout' ? 'checkout' : 'interest'

    let existing = await DemandPreorder.findOne({
      request: requestId,
      user: session.user.id,
    })

    if (mode === 'checkout') {
      if (existing?.status === 'locked_in') {
        return NextResponse.json({
          message: 'Lock-in fee already paid.',
          preordered: true,
          lockedIn: true,
          preorderCount: Number(demandReq.preorderCount ?? 0),
        })
      }

      if (!existing) {
        existing = await DemandPreorder.create({
          request: requestId,
          user: session.user.id,
          status: 'interest',
        })
        demandReq.preorderCount = Number(demandReq.preorderCount ?? 0) + 1
        await demandReq.save()
      }

      const amount = resolveLockFee(demandReq)
      const origin = new URL(request.url).origin
      const stripeSession = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        mode: 'payment',
        customer_email: session.user.email ?? undefined,
        success_url: `${origin}/demand/${requestId}?lockin=success`,
        cancel_url: `${origin}/demand/${requestId}?lockin=cancelled`,
        line_items: [
          {
            price_data: {
              currency: 'inr',
              product_data: {
                name: `${demandReq.productName} lock-in fee`,
                description:
                  'Reserve first access to this Freshiby demand signal. Fully refundable if the seller fails to fulfill.',
              },
              unit_amount: amount * 100,
            },
            quantity: 1,
          },
        ],
        metadata: {
          type: 'demand_lockin',
          requestId,
          userId: session.user.id,
          amount: String(amount),
        },
      })

      existing.stripeSessionId = stripeSession.id
      await existing.save()

      return NextResponse.json({
        message: 'Lock-in checkout created.',
        url: stripeSession.url,
        lockFeeAmount: amount,
        preordered: true,
        lockedIn: false,
        preorderCount: Number(demandReq.preorderCount ?? 0),
      })
    }

    if (existing?.status === 'locked_in') {
      return NextResponse.json({
        message: 'Lock-in fee already paid.',
        preordered: true,
        lockedIn: true,
        preorderCount: Number(demandReq.preorderCount ?? 0),
      })
    }

    let preordered = false
    if (existing) {
      await DemandPreorder.deleteOne({ _id: existing._id })
      demandReq.preorderCount = Math.max(0, Number(demandReq.preorderCount ?? 0) - 1)
    } else {
      await DemandPreorder.create({
        request: requestId,
        user: session.user.id,
        status: 'interest',
      })
      demandReq.preorderCount = Number(demandReq.preorderCount ?? 0) + 1
      preordered = true
    }

    await demandReq.save()

    return NextResponse.json({
      message: preordered ? 'Pre-order interest saved' : 'Pre-order interest removed',
      preordered,
      lockedIn: false,
      lockFeeAmount: resolveLockFee(demandReq),
      preorderCount: Number(demandReq.preorderCount ?? 0),
    })
  } catch (error) {
    console.error('[demand/preorder] POST error:', error)
    return NextResponse.json(
      { message: `Error toggling pre-order interest: ${error}` },
      { status: 500 },
    )
  }
}

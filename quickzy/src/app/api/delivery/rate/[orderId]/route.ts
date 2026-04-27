import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import connectDB from '@/lib/db'
import Order from '@/models/order.model'
import User from '@/models/user.model'

/**
 * POST /api/delivery/rate/[orderId]
 * Allows the customer to rate their delivery boy after order delivery (1-5 stars).
 * Updates the delivery boy's average rating and total delivery count.
 * The rating affects the delivery boy's priority tier and reward multiplier.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> },
) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const { orderId } = await params
    const body = await req.json()
    const score = Number(body.score)
    const review = typeof body.review === 'string' ? body.review.trim().slice(0, 500) : ''

    if (!Number.isInteger(score) || score < 1 || score > 5) {
      return NextResponse.json({ message: 'Rating must be between 1 and 5' }, { status: 400 })
    }

    await connectDB()

    // Find the order and verify ownership + delivery status
    const order = await Order.findById(orderId).lean() as Record<string, unknown> | null
    if (!order) {
      return NextResponse.json({ message: 'Order not found' }, { status: 404 })
    }

    if (String(order.user) !== session.user.id) {
      return NextResponse.json({ message: 'You can only rate your own deliveries' }, { status: 403 })
    }

    if (order.status !== 'delivered') {
      return NextResponse.json({ message: 'Order must be delivered before rating' }, { status: 400 })
    }

    if ((order.deliveryRating as Record<string, unknown> | undefined)?.score) {
      return NextResponse.json({ message: 'You have already rated this delivery' }, { status: 400 })
    }

    if (!order.assignedDeliveryBoy) {
      return NextResponse.json({ message: 'No delivery partner assigned to this order' }, { status: 400 })
    }

    // Save rating on the order
    await Order.findByIdAndUpdate(orderId, {
      $set: {
        'deliveryRating.score': score,
        'deliveryRating.review': review,
        'deliveryRating.ratedAt': new Date(),
      },
    })

    // Update delivery boy's average rating and total deliveries
    const deliveryBoyId = order.assignedDeliveryBoy
    const deliveryBoy = await User.findById(deliveryBoyId)
      .select('deliveryMetrics')
      .lean() as Record<string, unknown> | null

    const metrics = (deliveryBoy?.deliveryMetrics ?? {}) as {
      avgRating?: number
      totalDeliveries?: number
    }
    const currentAvg = metrics.avgRating ?? 0
    const currentTotal = metrics.totalDeliveries ?? 0

    // Calculate new average rating (weighted incremental average)
    const ratedCount = currentTotal > 0 ? currentTotal : 1
    const newAvg = ((currentAvg * ratedCount) + score) / (ratedCount + 1)

    await User.findByIdAndUpdate(deliveryBoyId, {
      $set: {
        'deliveryMetrics.avgRating': Math.round(newAvg * 100) / 100,
        'deliveryMetrics.lastActiveAt': new Date(),
      },
      $inc: {
        'deliveryMetrics.totalDeliveries': 1,
      },
    })

    // Determine priority tier based on average rating
    let priorityTier: string
    let rewardMultiplier: number
    if (newAvg >= 4.5) {
      priorityTier = 'platinum'
      rewardMultiplier = 1.5
    } else if (newAvg >= 4.0) {
      priorityTier = 'gold'
      rewardMultiplier = 1.25
    } else if (newAvg >= 3.5) {
      priorityTier = 'silver'
      rewardMultiplier = 1.1
    } else {
      priorityTier = 'bronze'
      rewardMultiplier = 1.0
    }

    return NextResponse.json({
      message: 'Thank you for rating your delivery!',
      rating: { score, review },
      deliveryBoyStats: {
        avgRating: Math.round(newAvg * 100) / 100,
        priorityTier,
        rewardMultiplier,
      },
    })
  } catch (error) {
    console.error('[delivery/rate] Error:', error)
    return NextResponse.json({ message: 'Failed to submit rating' }, { status: 500 })
  }
}

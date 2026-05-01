import connectDB from '@/lib/db'
import Order from '@/models/order.model'

/**
 * Compute the Seller Reliability Score (SRS) from fulfillment history.
 *
 * SRS is a 0–1 score (lower = more reliable):
 * - On-time delivery rate (40%)
 * - Order completion rate (40%)
 * - Cancellation penalty (20%)
 *
 * Used in bid scoring: bid.bidScore = price*0.5 + speed*0.3 + SRS*0.2
 */
export async function computeSRS(sellerId: string): Promise<number> {
  await connectDB()

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)

  const orders = await Order.find({
    store: sellerId,
    createdAt: { $gte: thirtyDaysAgo },
  })
    .select('status deliveryAt estimatedDeliveryAt')
    .lean()

  if (!orders.length) return 0.5 // neutral score for new sellers

  const totalOrders = orders.length
  const delivered = orders.filter((o: any) => o.status === 'delivered')
  const cancelled = orders.filter((o: any) => o.status === 'cancelled')

  const completionRate = delivered.length / totalOrders // 1.0 = perfect
  const cancellationRate = cancelled.length / totalOrders // 0 = perfect

  // On-time rate: delivered before or at estimated time
  let onTimeCount = 0
  for (const o of delivered as any[]) {
    if (o.deliveryAt && o.estimatedDeliveryAt) {
      if (new Date(o.deliveryAt) <= new Date(o.estimatedDeliveryAt)) {
        onTimeCount++
      }
    } else {
      onTimeCount++ // no estimate = assume on time
    }
  }
  const onTimeRate = delivered.length > 0 ? onTimeCount / delivered.length : 0.5

  // SRS = weighted average (lower = better for bid scoring)
  // Convert to 0-1 where 0 = best seller
  const srs =
    (1 - onTimeRate) * 0.4 + // on-time: 1.0 rate → 0.0 score
    (1 - completionRate) * 0.4 + // completion: 1.0 rate → 0.0 score
    cancellationRate * 0.2 // cancellations: 0% → 0.0 score

  return Math.round(srs * 10000) / 10000
}

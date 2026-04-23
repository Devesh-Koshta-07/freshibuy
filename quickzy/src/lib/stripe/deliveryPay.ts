import connectDB from "@/lib/db"
import Order from "@/models/order.model"
import User from "@/models/user.model"
import mongoose from "mongoose"

/**
 * FRESHIBY Delivery Pay AI
 *
 * Calculates delivery partner earnings per order and weekly totals.
 *
 * Per-Order Formula:
 *   base_fee = ₹25 flat (0-2km) + ₹5/km beyond
 *   surge = demand_ratio > 1.5 ? 1.3x : (rain ? 1.2x : 1.0x)
 *   partner_share = (base_fee × surge) × 0.70
 *   platform_cut  = (base_fee × surge) × 0.30
 *
 * Performance Bonuses (Auto-Applied):
 *   10+ deliveries in a day   → ₹50
 *   Rating > 4.8 for 30 days  → ₹200/month
 *   Zero cancellations/week   → ₹100/week
 *   100+ deliveries in month  → ₹500/month
 *
 * Weekly Auto-Payout: Sunday 11:00 PM IST
 */

// ── Configuration ──
const BASE_FEE_FLAT = 25 // ₹25 for 0–2km
const BASE_DISTANCE_KM = 2
const PER_KM_RATE = 5 // ₹5 per km beyond 2km
const SURGE_THRESHOLD = 1.5 // demand_ratio above which surge kicks in
const SURGE_MULTIPLIER = 1.3
const RAIN_MULTIPLIER = 1.2
const PARTNER_SHARE_PERCENT = 0.70
const PLATFORM_SHARE_PERCENT = 0.30

// Pro user bonus from subscription pool
const PRO_USER_BONUS = 5 // ₹5 extra to partner when order is from Pro user

// Performance bonuses
const BONUS_DAILY_10_DELIVERIES = 50
const BONUS_MONTHLY_RATING_48 = 200
const BONUS_WEEKLY_ZERO_CANCEL = 100
const BONUS_MONTHLY_100_DELIVERIES = 500

export interface DeliveryEarningsResult {
  baseFee: number
  distanceKm: number
  surgeMultiplier: number
  surgeReason: string
  totalFee: number
  partnerEarning: number
  platformCut: number
  proBonus: number
}

/**
 * Calculate delivery fee and partner earnings for a single order.
 */
export function calculateDeliveryEarnings({
  distanceKm,
  demandRatio = 1.0,
  isRaining = false,
  isProUser = false,
}: {
  distanceKm: number
  demandRatio?: number
  isRaining?: boolean
  isProUser?: boolean
}): DeliveryEarningsResult {
  // Base fee
  const extraKm = Math.max(0, distanceKm - BASE_DISTANCE_KM)
  const baseFee = BASE_FEE_FLAT + extraKm * PER_KM_RATE

  // Surge
  let surgeMultiplier = 1.0
  let surgeReason = "none"

  if (demandRatio > SURGE_THRESHOLD) {
    surgeMultiplier = SURGE_MULTIPLIER
    surgeReason = `demand_ratio=${demandRatio.toFixed(2)}`
  } else if (isRaining) {
    surgeMultiplier = RAIN_MULTIPLIER
    surgeReason = "rain"
  }

  const totalFee = Math.round(baseFee * surgeMultiplier)
  const partnerEarning = Math.round(totalFee * PARTNER_SHARE_PERCENT)
  const platformCut = Math.round(totalFee * PLATFORM_SHARE_PERCENT)
  const proBonus = isProUser ? PRO_USER_BONUS : 0

  return {
    baseFee: Math.round(baseFee),
    distanceKm,
    surgeMultiplier,
    surgeReason,
    totalFee,
    partnerEarning: partnerEarning + proBonus,
    platformCut,
    proBonus,
  }
}

/**
 * Calculate weekly performance bonuses for a delivery partner.
 */
export async function calculatePerformanceBonuses(
  partnerId: string,
): Promise<{
  bonuses: Array<{ type: string; amount: number; reason: string }>
  totalBonus: number
}> {
  await connectDB()

  const now = new Date()
  const startOfWeek = new Date(now)
  startOfWeek.setDate(now.getDate() - now.getDay()) // Sunday
  startOfWeek.setHours(0, 0, 0, 0)

  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  const partnerOid = new mongoose.Types.ObjectId(partnerId)

  const bonuses: Array<{ type: string; amount: number; reason: string }> = []

  // ── Daily 10+ deliveries bonus ──
  // Check if any day this week had 10+ deliveries
  const dailyCounts = await Order.aggregate([
    {
      $match: {
        assignedDeliveryBoy: partnerOid,
        status: "delivered",
        deliveryAt: { $gte: startOfWeek },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$deliveryAt" } },
        count: { $sum: 1 },
      },
    },
  ])

  const daysWithBonus = dailyCounts.filter((d) => d.count >= 10).length
  if (daysWithBonus > 0) {
    bonuses.push({
      type: "daily_10_deliveries",
      amount: BONUS_DAILY_10_DELIVERIES * daysWithBonus,
      reason: `${daysWithBonus} day(s) with 10+ deliveries this week`,
    })
  }

  // ── Weekly zero cancellations ──
  const cancelledCount = await Order.countDocuments({
    assignedDeliveryBoy: partnerOid,
    status: "cancelled",
    createdAt: { $gte: startOfWeek },
  })

  const weekDeliveryCount = await Order.countDocuments({
    assignedDeliveryBoy: partnerOid,
    status: "delivered",
    deliveryAt: { $gte: startOfWeek },
  })

  if (cancelledCount === 0 && weekDeliveryCount > 0) {
    bonuses.push({
      type: "weekly_zero_cancel",
      amount: BONUS_WEEKLY_ZERO_CANCEL,
      reason: "Zero cancellations this week",
    })
  }

  // ── Monthly 100+ deliveries ──
  const monthlyDeliveryCount = await Order.countDocuments({
    assignedDeliveryBoy: partnerOid,
    status: "delivered",
    deliveryAt: { $gte: startOfMonth },
  })

  if (monthlyDeliveryCount >= 100) {
    bonuses.push({
      type: "monthly_100_deliveries",
      amount: BONUS_MONTHLY_100_DELIVERIES,
      reason: `${monthlyDeliveryCount} deliveries this month`,
    })
  }

  // ── Monthly rating > 4.8 ──
  const partner = (await User.findById(partnerId)
    .select("deliveryMetrics")
    .lean()) as { deliveryMetrics?: { avgRating?: number } } | null

  if (partner?.deliveryMetrics?.avgRating && partner.deliveryMetrics.avgRating >= 4.8) {
    bonuses.push({
      type: "monthly_rating_48",
      amount: BONUS_MONTHLY_RATING_48,
      reason: `Average rating ${partner.deliveryMetrics.avgRating.toFixed(1)} (≥4.8)`,
    })
  }

  const totalBonus = bonuses.reduce((sum, b) => sum + b.amount, 0)

  return { bonuses, totalBonus }
}

/**
 * Calculate total weekly earnings for a delivery partner.
 * Used by the Sunday auto-payout cron.
 */
export async function calculateWeeklyPayout(partnerId: string): Promise<{
  deliveryEarnings: number
  orderCount: number
  performanceBonuses: number
  bonusDetails: Array<{ type: string; amount: number; reason: string }>
  totalPayout: number
  weekStart: Date
  weekEnd: Date
}> {
  await connectDB()

  const now = new Date()
  const weekStart = new Date(now)
  weekStart.setDate(now.getDate() - 7)
  weekStart.setHours(0, 0, 0, 0)

  const weekEnd = new Date(now)
  weekEnd.setHours(23, 59, 59, 999)

  // Sum up all delivery earnings from orders this week
  const partnerOid = new mongoose.Types.ObjectId(partnerId)
  const weekOrders = await Order.find({
    assignedDeliveryBoy: partnerOid,
    status: "delivered",
    deliveryAt: { $gte: weekStart, $lte: weekEnd },
  })
    .select("totalAmount address")
    .lean()

  // Calculate earnings per order (simplified: use flat rate for now)
  let deliveryEarnings = 0
  for (const _order of weekOrders) {
    const earning = calculateDeliveryEarnings({ distanceKm: 3 }) // Default 3km
    deliveryEarnings += earning.partnerEarning
  }

  // Performance bonuses
  const { bonuses, totalBonus } = await calculatePerformanceBonuses(partnerId)

  return {
    deliveryEarnings,
    orderCount: weekOrders.length,
    performanceBonuses: totalBonus,
    bonusDetails: bonuses,
    totalPayout: deliveryEarnings + totalBonus,
    weekStart,
    weekEnd,
  }
}

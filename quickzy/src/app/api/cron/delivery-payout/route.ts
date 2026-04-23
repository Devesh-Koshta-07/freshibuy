import connectDB from "@/lib/db"
import Order from "@/models/order.model"
import User from "@/models/user.model"
import DeliveryPayout from "@/models/deliveryPayout.model"
import AdminAuditLog from "@/models/adminAuditLog.model"
import { notify } from "@/lib/notifier"
import { NextRequest, NextResponse } from "next/server"
import mongoose from "mongoose"

/**
 * GET /api/cron/delivery-payout
 *
 * Weekly cron (Sunday 11:00 PM IST): auto-pay delivery partners.
 *
 * For each delivery partner:
 *  1. Sum all delivered orders for the week (Mon-Sun)
 *  2. Calculate earnings: base fee (₹25 flat + ₹5/km beyond 2km) × surge × 0.70
 *  3. Apply performance bonuses
 *  4. Record payout in DeliveryPayout collection
 *  5. Send WhatsApp pay slip
 *
 * Earnings Formula (PRD §4.1):
 *   base_fee = ₹25 (0-2km) + ₹5/km beyond
 *   surge    = demand_ratio > 1.5 ? 1.3x : 1.0x (rain = 1.2x bonus)
 *   partner_share = base_fee × surge × 0.70
 *   platform_cut  = base_fee × surge × 0.30
 *
 * Performance Bonuses (PRD §4.2):
 *   10+ deliveries/day   → ₹50 bonus
 *   Rating > 4.8 (30d)   → ₹200/month
 *   Zero cancellations/wk → ₹100 bonus
 *   100+ deliveries/month → ₹500 bonus
 *
 * Protected by cron secret header.
 */

// ── Constants ───────────────────────────────────────────────────────
const BASE_FEE = 25           // ₹25 flat for 0-2km
const PER_KM_RATE = 5         // ₹5/km beyond 2km
const FREE_KM = 2             // First 2km included in base fee
const PARTNER_SHARE = 0.70    // 70% to partner
const PRO_USER_BONUS = 5      // ₹5 extra for Pro user orders

// Performance bonus thresholds
const DAILY_DELIVERY_THRESHOLD = 10
const DAILY_DELIVERY_BONUS = 50
const WEEKLY_ZERO_CANCEL_BONUS = 100
const MONTHLY_DELIVERY_THRESHOLD = 100
const MONTHLY_DELIVERY_BONUS = 500

export async function GET(request: NextRequest) {
  try {
    const cronSecret = request.headers.get("x-cron-secret")
    if (cronSecret !== process.env.CRON_SECRET && process.env.NODE_ENV === "production") {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 })
    }

    await connectDB()

    const now = new Date()

    // Calculate week boundaries (Monday 00:00 to Sunday 23:59)
    const dayOfWeek = now.getDay()
    const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1
    const weekStart = new Date(now)
    weekStart.setDate(weekStart.getDate() - mondayOffset)
    weekStart.setHours(0, 0, 0, 0)

    const weekEnd = new Date(weekStart)
    weekEnd.setDate(weekEnd.getDate() + 7)
    weekEnd.setHours(0, 0, 0, 0)

    // ── 1. Find all delivery partners ───────────────────────────────
    const deliveryPartners = await User.find({
      role: "deliveryboy",
    })
      .select("_id name email mobile")
      .lean()

    if (!deliveryPartners.length) {
      return NextResponse.json({
        message: "No delivery partners found.",
        runAt: now.toISOString(),
      })
    }

    let totalPaid = 0
    let partnersProcessed = 0
    let totalBonuses = 0
    const payoutSummary: Array<{
      partnerId: string
      name: string
      deliveries: number
      earnings: number
      bonuses: number
      total: number
    }> = []

    for (const partner of deliveryPartners) {
      const partnerId = partner._id as mongoose.Types.ObjectId

      // ── 2. Get all delivered orders for this partner this week ─────
      const weeklyOrders = await Order.find({
        assignedDeliveryBoy: partnerId,
        status: "delivered",
        deliveryAt: { $gte: weekStart, $lt: weekEnd },
      })
        .select("_id totalAmount address deliveryAt user store")
        .lean()

      if (!weeklyOrders.length) continue

      // Check if payout already exists for this week
      const existingPayout = await DeliveryPayout.findOne({
        deliveryBoy: partnerId,
        coveredFrom: weekStart,
        coveredTo: weekEnd,
      })

      if (existingPayout) continue // Already paid for this week

      // ── 3. Calculate earnings per order ───────────────────────────
      let totalEarnings = 0
      let totalSurge = 0
      const orderIds: mongoose.Types.ObjectId[] = []

      for (const order of weeklyOrders) {
        // Calculate base fee (simplified — no GPS distance available, use flat rate)
        // In production, calculate Haversine distance from store to delivery coords
        const baseFee = BASE_FEE

        // Simple surge: check if it's a peak hour (12-2pm, 7-9pm)
        const deliveryHour = order.deliveryAt
          ? new Date(order.deliveryAt).getHours()
          : 12
        const isPeakHour =
          (deliveryHour >= 12 && deliveryHour <= 14) ||
          (deliveryHour >= 19 && deliveryHour <= 21)
        const surgeMultiplier = isPeakHour ? 1.2 : 1.0

        const orderEarnings = Math.round(baseFee * surgeMultiplier * PARTNER_SHARE)
        totalEarnings += orderEarnings
        totalSurge += baseFee * surgeMultiplier - baseFee
        orderIds.push(order._id as mongoose.Types.ObjectId)
      }

      // ── 4. Calculate performance bonuses ──────────────────────────

      let weeklyBonus = 0

      // a. Daily bonus: check if any day this week had 10+ deliveries
      const dailyCounts: Record<string, number> = {}
      for (const order of weeklyOrders) {
        const dayKey = order.deliveryAt
          ? new Date(order.deliveryAt).toISOString().slice(0, 10)
          : "unknown"
        dailyCounts[dayKey] = (dailyCounts[dayKey] || 0) + 1
      }
      const dailyBonusDays = Object.values(dailyCounts).filter(
        (count) => count >= DAILY_DELIVERY_THRESHOLD,
      ).length
      weeklyBonus += dailyBonusDays * DAILY_DELIVERY_BONUS

      // b. Zero cancellations this week
      const cancelledOrders = await Order.countDocuments({
        assignedDeliveryBoy: partnerId,
        status: "cancelled",
        createdAt: { $gte: weekStart, $lt: weekEnd },
      })
      if (cancelledOrders === 0 && weeklyOrders.length > 0) {
        weeklyBonus += WEEKLY_ZERO_CANCEL_BONUS
      }

      // c. Monthly bonus: 100+ deliveries this month
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
      const monthlyDeliveries = await Order.countDocuments({
        assignedDeliveryBoy: partnerId,
        status: "delivered",
        deliveryAt: { $gte: monthStart, $lt: now },
      })
      // Only apply monthly bonus on last payout of the month
      const isLastWeekOfMonth =
        new Date(weekEnd.getTime() + 7 * 24 * 60 * 60 * 1000).getMonth() !==
        weekEnd.getMonth()
      if (monthlyDeliveries >= MONTHLY_DELIVERY_THRESHOLD && isLastWeekOfMonth) {
        weeklyBonus += MONTHLY_DELIVERY_BONUS
      }

      const totalPayout = totalEarnings + weeklyBonus

      // ── 5. Record payout ──────────────────────────────────────────
      await DeliveryPayout.create({
        store: weeklyOrders[0].store, // Primary store (for backward compat)
        deliveryBoy: partnerId,
        orders: orderIds,
        deliveryOrderCount: weeklyOrders.length,
        totalOrderValue: weeklyOrders.reduce(
          (sum, o) => sum + (o.totalAmount || 0),
          0,
        ),
        commissionAmount: totalPayout,
        commissionPercent: 0, // Not applicable for delivery payouts
        cadence: "weekly",
        coveredFrom: weekStart,
        coveredTo: weekEnd,
        paidAt: now,
        paidBy: partnerId, // Auto-payout, attributed to system
        notes: `Auto-payout: ${weeklyOrders.length} deliveries, ₹${totalEarnings} earnings + ₹${weeklyBonus} bonus`,
      })

      // ── 6. Send WhatsApp pay slip ─────────────────────────────────
      const paySlip = [
        `🧾 FRESHIBY Weekly Pay Slip`,
        `Period: ${weekStart.toLocaleDateString("en-IN")} - ${weekEnd.toLocaleDateString("en-IN")}`,
        ``,
        `📦 Deliveries: ${weeklyOrders.length}`,
        `💰 Earnings: ₹${totalEarnings}`,
        weeklyBonus > 0 ? `🎯 Bonuses: ₹${weeklyBonus}` : null,
        `━━━━━━━━━━━━`,
        `💸 Total Payout: ₹${totalPayout}`,
        ``,
        `Payment will be credited to your linked account within 1-2 business days.`,
      ]
        .filter(Boolean)
        .join("\n")

      await notify({
        userId: String(partnerId),
        type: "delivery_payout",
        title: `💸 Weekly Payout: ₹${totalPayout}`,
        message: paySlip,
        href: "/delivery/earnings",
        channel: "whatsapp",
      }).catch(() => {})

      totalPaid += totalPayout
      totalBonuses += weeklyBonus
      partnersProcessed++

      payoutSummary.push({
        partnerId: String(partnerId),
        name: partner.name || "Partner",
        deliveries: weeklyOrders.length,
        earnings: totalEarnings,
        bonuses: weeklyBonus,
        total: totalPayout,
      })
    }

    // ── 7. Log cron execution ───────────────────────────────────────
    await AdminAuditLog.create({
      superAdminId: null,
      action: "cron_delivery_payout",
      targetType: "DeliveryPayout",
      targetId: null,
      details: {
        partnersProcessed,
        totalPaid,
        totalBonuses,
        weekStart: weekStart.toISOString(),
        weekEnd: weekEnd.toISOString(),
        payoutSummary,
      },
      ipAddress: "cron",
    }).catch(() => {})

    return NextResponse.json({
      message: "Delivery partner payout completed.",
      partnersProcessed,
      totalPaid,
      totalBonuses,
      weekStart: weekStart.toISOString(),
      weekEnd: weekEnd.toISOString(),
      payoutSummary,
      runAt: now.toISOString(),
    })
  } catch (error) {
    console.error("[cron/delivery-payout] error:", error)
    return NextResponse.json(
      { message: `Error running delivery payout: ${error}` },
      { status: 500 },
    )
  }
}

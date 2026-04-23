import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isSuperAdmin } from "@/lib/rbac"
import { redisGetJSON, redisSetJSON } from "@/lib/redis"
import User from "@/models/user.model"
import Order from "@/models/order.model"
import EscrowLedger from "@/models/escrowLedger.model"
import DemandRequest from "@/models/demandRequest.model"
import ProductListingRequest from "@/models/productListingRequest.model"
import { NextResponse } from "next/server"

/**
 * GET /api/superadmin/platform-stats
 * Real-time platform overview — cached 1 minute.
 */

const CACHE_KEY = "superadmin:platform-stats"
const CACHE_TTL = 60 // 1 minute

export async function GET() {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: "Super Admin access required." }, { status: 403 })
    }

    // Check cache
    const cached = await redisGetJSON<Record<string, unknown>>(CACHE_KEY)
    if (cached) {
      return NextResponse.json({ ...cached, fromCache: true })
    }

    // Gather all stats in parallel
    const [
      totalUsers,
      totalStores,
      totalDeliveryBoys,
      totalOrders,
      todayOrders,
      totalDemandRequests,
      pendingListings,
      escrowStats,
    ] = await Promise.all([
      User.countDocuments({ role: "user" }),
      User.countDocuments({ role: "admin" }),
      User.countDocuments({ role: "deliveryboy" }),
      Order.countDocuments(),
      Order.countDocuments({
        createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
      }),
      DemandRequest.countDocuments(),
      ProductListingRequest.countDocuments({ status: "pending" }),
      EscrowLedger.aggregate([
        {
          $group: {
            _id: null,
            totalGross: { $sum: "$grossAmount" },
            totalCommission: { $sum: "$commissionAmount" },
            totalSettled: {
              $sum: { $cond: [{ $eq: ["$status", "settled"] }, "$netPayout", 0] },
            },
            pendingSettlement: {
              $sum: { $cond: [{ $eq: ["$status", "captured"] }, "$netPayout", 0] },
            },
            failedCount: {
              $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] },
            },
          },
        },
      ]),
    ])

    const escrow = escrowStats[0] || {
      totalGross: 0,
      totalCommission: 0,
      totalSettled: 0,
      pendingSettlement: 0,
      failedCount: 0,
    }

    // Demand by status
    const demandByStatus = await DemandRequest.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ])

    const stats = {
      users: {
        total: totalUsers,
        stores: totalStores,
        deliveryBoys: totalDeliveryBoys,
      },
      orders: {
        total: totalOrders,
        today: todayOrders,
      },
      demand: {
        total: totalDemandRequests,
        byStatus: Object.fromEntries(demandByStatus.map((s) => [s._id, s.count])),
      },
      listings: {
        pendingReview: pendingListings,
      },
      financials: {
        gmv: escrow.totalGross,
        totalCommission: escrow.totalCommission,
        totalSettled: escrow.totalSettled,
        pendingSettlement: escrow.pendingSettlement,
        failedSettlements: escrow.failedCount,
      },
      generatedAt: new Date().toISOString(),
    }

    // Cache for 1 minute
    await redisSetJSON(CACHE_KEY, stats, CACHE_TTL).catch(() => {})

    return NextResponse.json(stats)
  } catch (error) {
    console.error("[superadmin/platform-stats] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching platform stats: ${error}` },
      { status: 500 },
    )
  }
}

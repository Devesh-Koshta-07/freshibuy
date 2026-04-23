import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isSuperAdmin } from "@/lib/rbac"
import { redisGetJSON, redisSetJSON } from "@/lib/redis"
import DemandRequest from "@/models/demandRequest.model"
import { NextRequest, NextResponse } from "next/server"

/**
 * GET /api/superadmin/demand-graph
 * Aggregated demand map data for the Super Admin Demand Graph Control Panel.
 * Shows: demand by city/category/velocity, top items, fulfillment rates.
 * Heavy pipeline — cached 15 minutes.
 */

const CACHE_KEY = "superadmin:demand-graph"
const CACHE_TTL = 900 // 15 minutes

export async function GET(request: NextRequest) {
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

    // Demand by city
    const demandByCity = await DemandRequest.aggregate([
      { $group: { _id: "$city", count: { $sum: 1 }, totalUpvotes: { $sum: "$upvoteCount" } } },
      { $sort: { totalUpvotes: -1 } },
      { $limit: 30 },
    ])

    // Demand by category
    const demandByCategory = await DemandRequest.aggregate([
      { $group: { _id: "$category", count: { $sum: 1 }, totalUpvotes: { $sum: "$upvoteCount" } } },
      { $sort: { totalUpvotes: -1 } },
      { $limit: 20 },
    ])

    // Top 20 most-requested items nationally
    const topItems = await DemandRequest.find({ status: { $ne: "fulfilled" } })
      .sort({ upvoteCount: -1 })
      .limit(20)
      .select("productName category city upvoteCount status createdAt")
      .lean()

    // Demand-to-fulfillment rate by category
    const fulfillmentByCategory = await DemandRequest.aggregate([
      {
        $group: {
          _id: "$category",
          total: { $sum: 1 },
          fulfilled: {
            $sum: { $cond: [{ $eq: ["$status", "fulfilled"] }, 1, 0] },
          },
        },
      },
      {
        $project: {
          _id: 1,
          total: 1,
          fulfilled: 1,
          fulfillmentRate: {
            $cond: [
              { $gt: ["$total", 0] },
              { $round: [{ $multiply: [{ $divide: ["$fulfilled", "$total"] }, 100] }, 1] },
              0,
            ],
          },
        },
      },
      { $sort: { total: -1 } },
    ])

    // Unfulfilled high-demand (50+ upvotes, not fulfilled)
    const unfulfilledHighDemand = await DemandRequest.find({
      upvoteCount: { $gte: 50 },
      status: { $ne: "fulfilled" },
    })
      .sort({ upvoteCount: -1 })
      .limit(20)
      .select("productName category city upvoteCount status")
      .lean()

    // Upvote velocity: requests with most upvote growth in past 24h
    // (approximation: highest upvote count with recent creation)
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)
    const highVelocity = await DemandRequest.find({
      createdAt: { $gte: twentyFourHoursAgo },
      status: { $ne: "fulfilled" },
    })
      .sort({ upvoteCount: -1 })
      .limit(10)
      .select("productName category city upvoteCount status createdAt")
      .lean()

    // Summary stats
    const [totalDemandRequests, fulfilledCount, openCount] = await Promise.all([
      DemandRequest.countDocuments(),
      DemandRequest.countDocuments({ status: "fulfilled" }),
      DemandRequest.countDocuments({ status: "open" }),
    ])

    const result = {
      summary: {
        total: totalDemandRequests,
        fulfilled: fulfilledCount,
        open: openCount,
        fulfillmentRate:
          totalDemandRequests > 0
            ? Math.round((fulfilledCount / totalDemandRequests) * 1000) / 10
            : 0,
      },
      demandByCity,
      demandByCategory,
      topItems,
      fulfillmentByCategory,
      unfulfilledHighDemand,
      highVelocity,
      generatedAt: new Date().toISOString(),
    }

    // Cache for 15 minutes
    await redisSetJSON(CACHE_KEY, result, CACHE_TTL).catch(() => {})

    return NextResponse.json(result)
  } catch (error) {
    console.error("[superadmin/demand-graph] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching demand graph: ${error}` },
      { status: 500 },
    )
  }
}

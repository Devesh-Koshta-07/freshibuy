import connectDB from "@/lib/db"
import DemandRequest from "@/models/demandRequest.model"
import DemandUpvote from "@/models/demandUpvote.model"
import { NextRequest, NextResponse } from "next/server"

/**
 * GET /api/cron/upvote-anomaly
 * Runs every 30 minutes.
 * Flags demand requests with suspicious upvote velocity:
 * - >100 upvotes in 30 minutes from <10 unique IPs
 * Sets moderatorFlag on the demand request for review.
 */
export async function GET(request: NextRequest) {
  try {
    // Verify cron secret
    const cronSecret = request.headers.get("x-cron-secret")
    if (cronSecret !== process.env.CRON_SECRET && process.env.NODE_ENV === "production") {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 })
    }

    await connectDB()

    const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000)

    // Find requests with high recent upvote velocity
    // Group upvotes in last 30 minutes by request, count unique IPs
    const anomalies = await DemandUpvote.aggregate([
      { $match: { createdAt: { $gte: thirtyMinAgo } } },
      {
        $group: {
          _id: "$request",
          recentUpvotes: { $sum: 1 },
          uniqueIPs: { $addToSet: "$ipHash" },
        },
      },
      {
        $project: {
          _id: 1,
          recentUpvotes: 1,
          uniqueIPCount: { $size: "$uniqueIPs" },
        },
      },
      {
        $match: {
          recentUpvotes: { $gte: 100 },
          uniqueIPCount: { $lt: 10 },
        },
      },
    ])

    let flaggedCount = 0

    for (const anomaly of anomalies) {
      await DemandRequest.updateOne(
        { _id: anomaly._id, moderatorFlag: { $in: [null, undefined, ""] } },
        {
          $set: {
            moderatorFlag: `[AUTO] Suspicious upvote velocity: ${anomaly.recentUpvotes} upvotes in 30 min from ${anomaly.uniqueIPCount} unique IPs. Flagged at ${new Date().toISOString()}.`,
          },
        },
      )
      flaggedCount++
    }

    return NextResponse.json({
      message: `Upvote anomaly check completed.`,
      anomaliesDetected: anomalies.length,
      flaggedCount,
      runAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error("[cron/upvote-anomaly] error:", error)
    return NextResponse.json(
      { message: `Error running anomaly detection: ${error}` },
      { status: 500 },
    )
  }
}

import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isAdminOrAbove, isSuperAdmin } from "@/lib/rbac"
import DemandBoost from "@/models/demandBoost.model"
import { NextRequest, NextResponse } from "next/server"

/**
 * GET /api/demand/boost/analytics
 *
 * Returns analytics for the store owner's boost campaigns:
 *  - Total spend, impressions, clicks, conversions
 *  - Per-boost breakdown
 *  - ROI estimation
 *
 * Super Admin sees platform-wide analytics.
 */

export async function GET(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()
    if (!session?.user?.id || !isAdminOrAbove(session.user.role)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const days = Math.min(90, Math.max(1, Number(searchParams.get("days")) || 30))
    const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000)

    // Super Admin sees all boosts; store owners see only theirs
    const filter: Record<string, unknown> = {
      createdAt: { $gte: sinceDate },
    }
    if (!isSuperAdmin(session.user.role)) {
      filter.store = session.user.id
    }

    const boosts = await DemandBoost.find(filter)
      .populate("demandRequest", "productName category city upvoteCount status")
      .sort({ createdAt: -1 })
      .lean()

    // Aggregate totals
    let totalSpent = 0
    let totalBudget = 0
    let totalImpressions = 0
    let totalClicks = 0
    let totalConversions = 0
    let activeCampaigns = 0
    let completedCampaigns = 0

    const campaignDetails = boosts.map((boost: any /* eslint-disable-line @typescript-eslint/no-explicit-any */) => {
      const spent = boost.spent || 0
      const impressions = boost.impressions || 0
      const clicks = boost.clicks || 0
      const conversions = boost.conversions || 0

      totalSpent += spent
      totalBudget += boost.totalBudget || 0
      totalImpressions += impressions
      totalClicks += clicks
      totalConversions += conversions

      if (boost.status === "active") activeCampaigns++
      if (boost.status === "completed" || boost.status === "exhausted") completedCampaigns++

      const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(2) : "0.00"
      const conversionRate = clicks > 0 ? ((conversions / clicks) * 100).toFixed(2) : "0.00"
      const costPerClick = clicks > 0 ? (spent / clicks).toFixed(2) : "0.00"
      const costPerConversion = conversions > 0 ? (spent / conversions).toFixed(2) : "0.00"

      return {
        _id: boost._id,
        demandRequest: boost.demandRequest,
        targetCategory: boost.targetCategory,
        targetCity: boost.targetCity,
        dailyBudget: boost.dailyBudget,
        totalBudget: boost.totalBudget,
        spent,
        durationDays: boost.durationDays,
        startDate: boost.startDate,
        endDate: boost.endDate,
        status: boost.status,
        impressions,
        clicks,
        conversions,
        ctr: `${ctr}%`,
        conversionRate: `${conversionRate}%`,
        costPerClick: `₹${costPerClick}`,
        costPerConversion: `₹${costPerConversion}`,
      }
    })

    // Overall metrics
    const overallCtr = totalImpressions > 0
      ? ((totalClicks / totalImpressions) * 100).toFixed(2)
      : "0.00"
    const overallConversionRate = totalClicks > 0
      ? ((totalConversions / totalClicks) * 100).toFixed(2)
      : "0.00"
    const avgCostPerClick = totalClicks > 0
      ? (totalSpent / totalClicks).toFixed(2)
      : "0.00"

    return NextResponse.json({
      period: `Last ${days} days`,
      overview: {
        totalCampaigns: boosts.length,
        activeCampaigns,
        completedCampaigns,
        totalBudget,
        totalSpent,
        budgetUtilization: totalBudget > 0
          ? `${((totalSpent / totalBudget) * 100).toFixed(1)}%`
          : "0%",
        totalImpressions,
        totalClicks,
        totalConversions,
        ctr: `${overallCtr}%`,
        conversionRate: `${overallConversionRate}%`,
        avgCostPerClick: `₹${avgCostPerClick}`,
      },
      campaigns: campaignDetails,
    })
  } catch (error) {
    console.error("[demand/boost/analytics] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching analytics: ${error}` },
      { status: 500 },
    )
  }
}

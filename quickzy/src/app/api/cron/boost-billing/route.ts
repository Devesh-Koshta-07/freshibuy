import { NextResponse } from "next/server"
import connectDB from "@/lib/db"
import DemandBoost from "@/models/demandBoost.model"
import { notify } from "@/lib/notifier"

/**
 * GET /api/cron/boost-billing
 * Daily cron job: deducts dailyBudget from active boost campaigns.
 * Marks campaigns as 'exhausted' when budget runs out or end date passes.
 * Secured via CRON_SECRET header.
 *
 * Schedule: daily at 00:30 IST
 */
export async function GET(request: Request) {
  try {
    const cronSecret = request.headers.get("x-cron-secret") || ""
    if (cronSecret !== process.env.CRON_SECRET) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 })
    }

    await connectDB()
    const now = new Date()

    // 1. Find all active boosts
    const activeBoosts = await DemandBoost.find({ status: "active" })

    let billed = 0
    let exhausted = 0
    let expired = 0
    const storesNotified = new Set<string>()

    for (const boost of activeBoosts) {
      // Check if campaign has ended
      if (boost.endDate && new Date(boost.endDate) < now) {
        boost.status = "completed"
        await boost.save()
        expired++

        const storeId = boost.store.toString()
        if (!storesNotified.has(`expired_${storeId}_${boost._id}`)) {
          await notify({
            userId: storeId,
            type: "demand_signal",
            title: "📊 Boost Campaign Completed",
            message: `Your boost campaign has reached its end date. Total spent: ₹${boost.spent}/${boost.totalBudget}.`,
            href: "/admin/boosts",
          })
          storesNotified.add(`expired_${storeId}_${boost._id}`)
        }
        continue
      }

      // Deduct daily budget
      const newSpent = (boost.spent || 0) + boost.dailyBudget

      if (newSpent >= boost.totalBudget) {
        // Budget exhausted
        boost.spent = boost.totalBudget
        boost.status = "exhausted"
        await boost.save()
        exhausted++

        const storeId = boost.store.toString()
        await notify({
          userId: storeId,
          type: "warning",
          title: "⚠️ Boost Budget Exhausted",
          message: `Your boost campaign has used its entire ₹${boost.totalBudget} budget and is now paused.`,
          href: "/admin/boosts",
        })
      } else {
        boost.spent = newSpent
        await boost.save()
        billed++
      }
    }

    // 2. Also mark paused boosts that have passed their end date as completed
    const expiredPaused = await DemandBoost.updateMany(
      { status: "paused", endDate: { $lt: now } },
      { $set: { status: "completed" } },
    )

    return NextResponse.json({
      message: "Boost billing cycle complete.",
      billed,
      exhausted,
      expired: expired + (expiredPaused.modifiedCount || 0),
      totalProcessed: activeBoosts.length,
    })
  } catch (error) {
    console.error("[cron/boost-billing] error:", error)
    return NextResponse.json(
      { message: `Boost billing error: ${error}` },
      { status: 500 },
    )
  }
}

import connectDB from "@/lib/db"
import CreditWallet from "@/models/creditWallet.model"
import User from "@/models/user.model"
import { NextRequest, NextResponse } from "next/server"

/**
 * GET /api/cron/credit-expiry
 * Daily cron: expire credits older than 90 days.
 * Pro users are exempt from credit expiry.
 * Trigger via Vercel Cron or external scheduler.
 * Protected by cron secret header.
 */
export async function GET(request: NextRequest) {
  try {
    // Verify cron secret (prevents public access)
    const cronSecret = request.headers.get("x-cron-secret")
    if (cronSecret !== process.env.CRON_SECRET && process.env.NODE_ENV === "production") {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 })
    }

    await connectDB()

    const now = new Date()
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)

    // Get all Pro user IDs (exempt from expiry)
    const proUsers = await User.find({
      "proSubscription.active": true,
      "proSubscription.endDate": { $gte: now },
    })
      .select("_id")
      .lean()
    const proIds = new Set(proUsers.map((u) => String(u._id)))

    // Get all wallets with positive balance
    const wallets = await CreditWallet.find({ balance: { $gt: 0 } })

    let expiredCount = 0
    let totalExpiredAmount = 0

    for (const wallet of wallets) {
      // Skip Pro users
      if (proIds.has(String(wallet.user))) continue

      let expired = 0
      for (const tx of wallet.transactions) {
        if (
          tx.type === "credit" &&
          tx.expiresAt &&
          new Date(tx.expiresAt) < now &&
          !tx.expired
        ) {
          expired += tx.amount
          tx.expired = true
        }
      }

      if (expired > 0) {
        wallet.balance = Math.max(0, wallet.balance - expired)
        wallet.transactions.push({
          type: "debit",
          amount: expired,
          reason: "Credits expired (90-day policy)",
          createdAt: now,
        } as any /* eslint-disable-line @typescript-eslint/no-explicit-any */)
        await wallet.save()
        expiredCount++
        totalExpiredAmount += expired
      }
    }

    return NextResponse.json({
      message: `Credit expiry completed.`,
      walletsAffected: expiredCount,
      totalExpiredAmount,
      proUsersExempt: proIds.size,
      runAt: now.toISOString(),
    })
  } catch (error) {
    console.error("[cron/credit-expiry] error:", error)
    return NextResponse.json(
      { message: `Error running credit expiry: ${error}` },
      { status: 500 },
    )
  }
}

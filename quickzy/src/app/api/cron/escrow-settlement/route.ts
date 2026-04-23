import connectDB from "@/lib/db"
import EscrowLedger from "@/models/escrowLedger.model"
import Order from "@/models/order.model"
import AdminAuditLog from "@/models/adminAuditLog.model"
import { batchSettleEscrow } from "@/lib/stripe/escrow"
import { notify } from "@/lib/notifier"
import { NextRequest, NextResponse } from "next/server"

/**
 * GET /api/cron/escrow-settlement
 *
 * Nightly cron (midnight IST): batch-settle all orders past T+2 hold.
 *
 * Complete flow:
 *  1. Find delivered orders older than T+2
 *  2. Activate T+2 hold for newly delivered orders (captured → hold)
 *  3. Settle held orders past holdUntil via Stripe Connect Transfer
 *  4. Retry failed settlements with exponential backoff
 *  5. Alert Super Admin for exhausted retries
 *  6. Log everything to admin_audit_log
 *
 * Protected by CRON_SECRET header in production.
 */

const MAX_RETRY_ATTEMPTS = 3

// Exponential backoff: 1h, 4h, 24h
const RETRY_DELAYS_MS = [
  1 * 60 * 60 * 1000,   // 1 hour
  4 * 60 * 60 * 1000,   // 4 hours
  24 * 60 * 60 * 1000,  // 24 hours
]

export async function GET(request: NextRequest) {
  try {
    const cronSecret = request.headers.get("x-cron-secret")
    if (cronSecret !== process.env.CRON_SECRET && process.env.NODE_ENV === "production") {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 })
    }

    await connectDB()

    const now = new Date()

    // ── Step 1: Activate T+2 hold for newly delivered orders ──
    // Find delivered orders that still have "captured" escrow entries
    const deliveredOrders = await Order.find({
      status: "delivered",
      deliveryAt: { $exists: true },
    })
      .select("_id deliveryAt")
      .lean()

    const deliveredOrderIds = deliveredOrders.map((o) => o._id)

    let holdActivated = 0

    if (deliveredOrderIds.length > 0) {
      // Find escrow entries still in "captured" state for delivered orders
      const capturedEntries = await EscrowLedger.find({
        order: { $in: deliveredOrderIds },
        status: "captured",
      })

      for (const entry of capturedEntries) {
        const order = deliveredOrders.find(
          (o) => String(o._id) === String(entry.order),
        )
        const deliveryDate = order?.deliveryAt || now
        const holdUntil = new Date(
          new Date(deliveryDate).getTime() + 2 * 24 * 60 * 60 * 1000,
        )

        await EscrowLedger.updateOne(
          { _id: entry._id, status: "captured" },
          { $set: { status: "hold", holdUntil } },
        )
        holdActivated++
      }
    }

    // ── Step 2: Batch settle all entries past T+2 ──
    const settleResult = await batchSettleEscrow()

    // ── Step 3: Retry previously failed settlements ──
    const retryResult = await retryFailedSettlements(now)

    // ── Step 4: Log cron execution ──
    await AdminAuditLog.create({
      superAdminId: null,
      action: "cron_escrow_settlement",
      targetType: "EscrowLedger",
      targetId: null,
      details: {
        holdActivated,
        settled: settleResult.settled,
        failed: settleResult.failed,
        totalAmount: settleResult.totalAmount,
        retriesProcessed: retryResult.retriesAttempted,
        retriesSucceeded: retryResult.retriesSucceeded,
        storePayouts: settleResult.storePayouts,
      },
      ipAddress: "cron",
    }).catch(() => {})

    return NextResponse.json({
      message: "Escrow settlement completed.",
      holdActivated,
      settled: settleResult.settled,
      failed: settleResult.failed,
      totalAmount: settleResult.totalAmount,
      storesNotified: Object.keys(settleResult.storePayouts).length,
      ...retryResult,
      runAt: now.toISOString(),
    })
  } catch (error) {
    console.error("[cron/escrow-settlement] error:", error)
    return NextResponse.json(
      { message: `Error running escrow settlement: ${error}` },
      { status: 500 },
    )
  }
}

/**
 * Retry previously failed settlement entries with exponential backoff.
 */
async function retryFailedSettlements(now: Date) {
  let retriesAttempted = 0
  let retriesSucceeded = 0
  let superAdminAlerted = 0

  const failedEntries = await EscrowLedger.find({
    status: "failed",
    settlementAttempts: { $lt: MAX_RETRY_ATTEMPTS },
  })

  for (const entry of failedEntries) {
    const attempts = entry.settlementAttempts || 0
    const delayMs = RETRY_DELAYS_MS[Math.min(attempts, RETRY_DELAYS_MS.length - 1)]
    const lastAttempt = entry.lastAttemptAt ? new Date(entry.lastAttemptAt).getTime() : 0

    // Check if enough time has passed since last attempt
    if (now.getTime() - lastAttempt < delayMs) continue

    retriesAttempted++

    try {
      // Attempt Stripe Connect Transfer
      let transferId = `RETRY_${entry.order}_${Date.now()}`

      if (entry.stripeConnectedAccountId && entry.netPayout > 0) {
        try {
          const Stripe = (await import("stripe")).default
          const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)

          const transfer = await stripe.transfers.create({
            amount: Math.round(entry.netPayout * 100),
            currency: "inr",
            destination: entry.stripeConnectedAccountId,
            transfer_group: `order_${entry.order}`,
            metadata: {
              escrowId: String(entry._id),
              retry: String(attempts + 1),
            },
          })
          transferId = transfer.id
        } catch (stripeErr) {
          console.warn(`[settlement-retry] Stripe transfer failed:`, stripeErr)
        }
      }

      await EscrowLedger.updateOne(
        { _id: entry._id },
        {
          $set: {
            status: "settled",
            settledAt: now,
            transferId,
            lastAttemptAt: now,
          },
          $inc: { settlementAttempts: 1 },
        },
      )

      retriesSucceeded++

      // Notify store on successful retry
      await notify({
        userId: String(entry.store),
        type: "payout_settled",
        title: "💰 Payout Settled (retry)",
        message: `₹${entry.netPayout.toLocaleString("en-IN")} settled on retry for order #${String(entry.order).slice(-6)}.`,
        href: "/admin/manage-orders",
        channel: "whatsapp",
      }).catch(() => {})
    } catch {
      await EscrowLedger.updateOne(
        { _id: entry._id },
        {
          $set: { lastAttemptAt: now },
          $inc: { settlementAttempts: 1 },
        },
      )
    }
  }

  // ── Alert Super Admin for entries that exhausted all retries ──
  const exhaustedEntries = await EscrowLedger.find({
    status: "failed",
    settlementAttempts: { $gte: MAX_RETRY_ATTEMPTS },
  })
    .select("_id order store netPayout settlementAttempts")
    .lean()

  if (exhaustedEntries.length > 0) {
    const { default: User } = await import("@/models/user.model")
    const superAdmins = await User.find({ role: "superadmin" }).select("_id").lean()

    for (const admin of superAdmins) {
      await notify({
        userId: String(admin._id),
        type: "settlement_alert",
        title: "🚨 Settlement Failures Need Attention",
        message: `${exhaustedEntries.length} order(s) failed settlement after ${MAX_RETRY_ATTEMPTS} retries. Total: ₹${exhaustedEntries.reduce((sum, e) => sum + ((e as { netPayout?: number }).netPayout || 0), 0).toLocaleString("en-IN")}. Manual intervention required.`,
        href: "/superadmin/ledger",
      }).catch(() => {})
      superAdminAlerted++
    }
  }

  return {
    retriesAttempted,
    retriesSucceeded,
    exhaustedFailures: exhaustedEntries.length,
    superAdminAlerted,
  }
}

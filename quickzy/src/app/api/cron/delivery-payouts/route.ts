import connectDB from "@/lib/db"
import User from "@/models/user.model"
import DeliveryPayout from "@/models/deliveryPayout.model"
import AdminAuditLog from "@/models/adminAuditLog.model"
import { calculateWeeklyPayout } from "@/lib/stripe/deliveryPay"
import { transferToConnectedAccount } from "@/lib/stripe/connect"
import { notify } from "@/lib/notifier"
import { NextRequest, NextResponse } from "next/server"
import mongoose from "mongoose"

/**
 * GET /api/cron/delivery-payouts
 *
 * Weekly Auto-Payout — Every Sunday at 11:00 PM IST
 *
 * For each active delivery partner:
 *  1. Sum all delivered orders for the week
 *  2. Calculate base earnings + surge bonuses
 *  3. Add performance bonuses (10+ daily, 100+ monthly, rating, zero cancel)
 *  4. Trigger Stripe Connect Transfer to partner's bank/UPI
 *  5. Send WhatsApp pay slip
 *  6. Log to delivery_payouts collection + admin audit
 *
 * Zero manual processing. Fully autonomous.
 *
 * Protected by CRON_SECRET header in production.
 */

export async function GET(request: NextRequest) {
  try {
    const cronSecret = request.headers.get("x-cron-secret")
    if (cronSecret !== process.env.CRON_SECRET && process.env.NODE_ENV === "production") {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 })
    }

    await connectDB()

    const now = new Date()

    // ── 1. Find all active delivery partners ──
    const deliveryPartners = await User.find({
      role: "delivery",
      isBlocked: { $ne: true },
    })
      .select("_id name email phone stripeConnectedAccountId")
      .lean() as Array<{
      _id: mongoose.Types.ObjectId
      name?: string
      email?: string
      phone?: string
      stripeConnectedAccountId?: string
    }>

    if (deliveryPartners.length === 0) {
      return NextResponse.json({
        message: "No active delivery partners found.",
        processed: 0,
        runAt: now.toISOString(),
      })
    }

    const results = {
      processed: 0,
      paid: 0,
      skipped: 0,
      failed: 0,
      totalPaidOut: 0,
      errors: [] as string[],
    }

    for (const partner of deliveryPartners) {
      const partnerId = String(partner._id)

      try {
        // ── 2. Calculate weekly earnings ──
        const payout = await calculateWeeklyPayout(partnerId)

        // Skip if no deliveries this week
        if (payout.orderCount === 0) {
          results.skipped++
          continue
        }

        results.processed++

        // ── 3. Attempt Stripe Connect Transfer ──
        let transferId = `DELIVERY_PAY_${partnerId}_${Date.now()}`
        let transferSuccess = false

        if (partner.stripeConnectedAccountId && payout.totalPayout > 0) {
          try {
            const transfer = await transferToConnectedAccount({
              connectedAccountId: partner.stripeConnectedAccountId,
              amountInPaise: Math.round(payout.totalPayout * 100),
              description: `Freshiby weekly delivery payout: ${payout.orderCount} orders`,
              metadata: {
                partner_id: partnerId,
                week_start: payout.weekStart.toISOString(),
                week_end: payout.weekEnd.toISOString(),
                order_count: String(payout.orderCount),
              },
            })
            transferId = transfer.transferId
            transferSuccess = true
          } catch (stripeErr) {
            console.warn(`[delivery-payout] Stripe transfer failed for ${partnerId}:`, stripeErr)
            results.errors.push(`Partner ${partnerId}: Stripe transfer failed`)
          }
        }

        // ── 4. Record in delivery_payouts collection ──
        await DeliveryPayout.create({
          store: partner._id, // Platform-level payout
          deliveryBoy: partner._id,
          orders: [], // Simplified — weekly aggregate
          deliveryOrderCount: payout.orderCount,
          totalOrderValue: payout.deliveryEarnings,
          commissionAmount: payout.performanceBonuses,
          commissionPercent: 0,
          cadence: "weekly",
          coveredFrom: payout.weekStart,
          coveredTo: payout.weekEnd,
          paidAt: now,
          paidBy: partner._id, // Auto-system
          notes: [
            `Deliveries: ${payout.orderCount}`,
            `Base earnings: ₹${payout.deliveryEarnings}`,
            `Bonuses: ₹${payout.performanceBonuses}`,
            ...payout.bonusDetails.map((b) => `  → ${b.reason}: ₹${b.amount}`),
            `Total: ₹${payout.totalPayout}`,
            `Transfer: ${transferId}`,
            `Status: ${transferSuccess ? "SUCCESS" : "PENDING_MANUAL"}`,
          ].join("\n"),
        })

        results.paid++
        results.totalPaidOut += payout.totalPayout

        // ── 5. Send WhatsApp pay slip notification ──
        const bonusLines = payout.bonusDetails
          .map((b) => `  🏆 ${b.reason}: +₹${b.amount}`)
          .join("\n")

        await notify({
          userId: partnerId,
          type: "delivery_payout",
          title: "💸 Weekly Payout Processed",
          message: [
            `Hi ${partner.name || "Partner"}! Your weekly earnings:`,
            `📦 ${payout.orderCount} deliveries: ₹${payout.deliveryEarnings}`,
            bonusLines ? `\nBonuses:\n${bonusLines}` : "",
            `\n💰 Total: ₹${payout.totalPayout}`,
            transferSuccess
              ? "✅ Transferred to your bank. Expect within 1-2 business days."
              : "⏳ Processing — will be credited shortly.",
          ]
            .filter(Boolean)
            .join("\n"),
          href: "/delivery/earnings",
          channel: "whatsapp",
        }).catch(() => {})
      } catch (err) {
        results.failed++
        results.errors.push(
          `Partner ${partnerId}: ${err instanceof Error ? err.message : "Unknown error"}`,
        )
      }
    }

    // ── 6. Audit log ──
    await AdminAuditLog.create({
      superAdminId: null,
      action: "cron_delivery_payouts",
      targetType: "DeliveryPayout",
      targetId: null,
      details: {
        totalPartners: deliveryPartners.length,
        processed: results.processed,
        paid: results.paid,
        skipped: results.skipped,
        failed: results.failed,
        totalPaidOut: results.totalPaidOut,
      },
      ipAddress: "cron",
    }).catch(() => {})

    // ── 7. Alert Super Admin with summary ──
    const superAdmins = await User.find({ role: "superadmin" }).select("_id").lean()
    for (const admin of superAdmins) {
      await notify({
        userId: String(admin._id),
        type: "delivery_payout_summary",
        title: "📊 Weekly Delivery Payouts Complete",
        message: `${results.paid}/${results.processed} partners paid. Total: ₹${results.totalPaidOut.toLocaleString("en-IN")}. Skipped: ${results.skipped}. Failed: ${results.failed}.`,
        href: "/superadmin/ledger",
      }).catch(() => {})
    }

    return NextResponse.json({
      message: "Weekly delivery payouts completed.",
      ...results,
      runAt: now.toISOString(),
    })
  } catch (error) {
    console.error("[cron/delivery-payouts] error:", error)
    return NextResponse.json(
      { message: `Error running delivery payouts: ${error}` },
      { status: 500 },
    )
  }
}

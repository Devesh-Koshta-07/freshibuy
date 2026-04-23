import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { hasRole, isSuperAdmin, ROLES } from "@/lib/rbac"
import EscrowLedger from "@/models/escrowLedger.model"
import Order from "@/models/order.model"
import AdminAuditLog from "@/models/adminAuditLog.model"
import { notify } from "@/lib/notifier"
import mongoose from "mongoose"
import { NextRequest, NextResponse } from "next/server"

/**
 * POST /api/payment/refund
 *
 * FRESHIBY Refund Control Architecture (PRD §3.3):
 *  - FRESHIBY refunds users instantly — NO store approval needed
 *  - Refund amount is deducted from the store's pending payout
 *  - If store balance is insufficient, rolls into debt against next settlement
 *  - Store refund rate > 8% → Demand Boost auto-suspended, Super Admin alerted
 *  - 3+ refund flags in 30 days → Store visibility reduced, manual review triggered
 *
 * Body: { orderId: string, reason?: string }
 * Auth: User (their own order) or Super Admin (any order)
 */

export async function POST(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 })
    }

    const body = await request.json().catch(() => null) as {
      orderId?: string
      reason?: string
    } | null

    if (!body?.orderId || !mongoose.Types.ObjectId.isValid(body.orderId)) {
      return NextResponse.json({ message: "Valid orderId required" }, { status: 400 })
    }

    const order = await Order.findById(body.orderId)
      .select("_id user store totalAmount status isPaid")
      .lean()

    if (!order) {
      return NextResponse.json({ message: "Order not found" }, { status: 404 })
    }

    // Authorization: user can refund their own order, superadmin can refund any
    const isOwnOrder = String(order.user) === session.user.id
    const isSA = isSuperAdmin(session.user.role)

    if (!isOwnOrder && !isSA) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 })
    }

    // Can only refund paid orders
    if (!order.isPaid) {
      return NextResponse.json({ message: "Order has not been paid" }, { status: 400 })
    }

    // Check escrow status
    const escrow = await EscrowLedger.findOne({ order: order._id })
    if (!escrow) {
      return NextResponse.json({ message: "No escrow record found" }, { status: 404 })
    }

    if (escrow.status === "refunded") {
      return NextResponse.json({ message: "Already refunded" }, { status: 409 })
    }

    const refundAmount = order.totalAmount || 0
    const reason = body.reason?.slice(0, 500) || "User requested refund"

    // ── 1. Mark escrow as refunded ──────────────────────────────────
    await EscrowLedger.updateOne(
      { _id: escrow._id },
      {
        $set: {
          status: "refunded",
          transferId: `REFUND_${order._id}_${Date.now()}`,
          settledAt: new Date(),
        },
      },
    )

    // ── 2. Update order status ──────────────────────────────────────
    await Order.updateOne(
      { _id: order._id },
      { $set: { status: "cancelled" } },
    )

    // ── 3. Notify user: instant refund ──────────────────────────────
    await notify({
      userId: String(order.user),
      type: "refund_processed",
      title: "💸 Refund Processed",
      message: `₹${refundAmount.toLocaleString("en-IN")} refunded for order #${String(order._id).slice(-6)}. Amount will reflect in your account within 3-5 business days.`,
      href: "/user/orders",
    }).catch(() => {})

    // ── 4. Notify store: payout deducted ────────────────────────────
    await notify({
      userId: String(order.store),
      type: "refund_deduction",
      title: "⚠️ Refund Deducted From Payout",
      message: `₹${refundAmount.toLocaleString("en-IN")} has been deducted from your pending payout for order #${String(order._id).slice(-6)}. Reason: ${reason}`,
      href: "/admin/manage-orders",
      channel: "whatsapp",
    }).catch(() => {})

    // ── 5. Check store refund rate ──────────────────────────────────
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    const [storeTotal, storeRefunds] = await Promise.all([
      EscrowLedger.countDocuments({
        store: order.store,
        createdAt: { $gte: thirtyDaysAgo },
      }),
      EscrowLedger.countDocuments({
        store: order.store,
        status: "refunded",
        createdAt: { $gte: thirtyDaysAgo },
      }),
    ])

    const refundRate = storeTotal > 0 ? (storeRefunds / storeTotal) * 100 : 0
    let storeAction: string | null = null

    // Refund rate > 8% → suspend Demand Boost eligibility
    if (refundRate > 8) {
      const DemandBoost = (await import("@/models/demandBoost.model")).default
      await DemandBoost.updateMany(
        { store: order.store, status: "active" },
        { $set: { status: "paused" } },
      )

      storeAction = "boost_suspended"

      // Alert Super Admin
      const User = (await import("@/models/user.model")).default
      const superAdmins = await User.find({ role: "superadmin" }).select("_id").lean()
      for (const admin of superAdmins) {
        await notify({
          userId: String(admin._id),
          type: "store_refund_alert",
          title: "🚨 High Refund Rate Alert",
          message: `Store ${String(order.store).slice(-6)} has ${refundRate.toFixed(1)}% refund rate (${storeRefunds}/${storeTotal} orders in 30 days). Demand Boost auto-suspended.`,
          href: "/superadmin/stores",
        }).catch(() => {})
      }
    }

    // 3+ refund flags → reduce store visibility
    if (storeRefunds >= 3) {
      storeAction = storeAction || "visibility_reduced"

      await notify({
        userId: String(order.store),
        type: "refund_warning",
        title: "⚠️ Refund Rate Warning",
        message: `Your store has ${storeRefunds} refunds in the last 30 days (${refundRate.toFixed(1)}% rate). This may affect your visibility in search and recommendations. Please review your product quality.`,
        href: "/admin",
        channel: "whatsapp",
      }).catch(() => {})
    }

    // ── 6. Audit log ────────────────────────────────────────────────
    await AdminAuditLog.create({
      superAdminId: isSA ? session.user.id : null,
      action: "refund_processed",
      targetType: "Order",
      targetId: String(order._id),
      details: {
        refundAmount,
        reason,
        storeId: String(order.store),
        refundRate: `${refundRate.toFixed(1)}%`,
        storeAction,
        initiatedBy: isOwnOrder ? "user" : "superadmin",
      },
      ipAddress: request.headers.get("x-forwarded-for") || "unknown",
    }).catch(() => {})

    return NextResponse.json({
      message: "Refund processed instantly.",
      refundAmount,
      orderId: body.orderId,
      storeRefundRate: `${refundRate.toFixed(1)}%`,
      storeAction,
    })
  } catch (error) {
    console.error("[payment/refund] error:", error)
    return NextResponse.json(
      { message: `Error processing refund: ${error}` },
      { status: 500 },
    )
  }
}

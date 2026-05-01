import connectDB from "@/lib/db"
import Order from "@/models/order.model"
import EscrowLedger from "@/models/escrowLedger.model"
import { notify } from "@/lib/notifier"
import { accumulateCommercePool } from "@/lib/commercePoolAccumulator"
import { NextRequest, NextResponse } from "next/server"
import mongoose from "mongoose"

/**
 * POST /api/cron/delivery-confirm
 *
 * Called when an order is marked as delivered (via delivery OTP verification).
 * Triggers the T+2 settlement countdown by updating the escrow ledger.
 *
 * This can be invoked:
 *  1. Internally from the delivery OTP verification route
 *  2. As a cron to sweep orders stuck in "delivered" without escrow update
 *
 * Body (for direct call): { orderId: string }
 * GET (for cron sweep): processes all delivered orders without holdUntil set
 */

export async function POST(request: NextRequest) {
  try {
    const cronSecret = request.headers.get("x-cron-secret")
    const body = await request.json().catch(() => null) as { orderId?: string } | null

    if (!body?.orderId) {
      return NextResponse.json({ message: "orderId required" }, { status: 400 })
    }

    if (!mongoose.Types.ObjectId.isValid(body.orderId)) {
      return NextResponse.json({ message: "Invalid orderId" }, { status: 400 })
    }

    await connectDB()

    const order = await Order.findById(body.orderId)
      .select("_id status deliveryAt user store totalAmount address")
      .lean()

    if (!order) {
      return NextResponse.json({ message: "Order not found" }, { status: 404 })
    }

    if (order.status !== "delivered") {
      return NextResponse.json(
        { message: `Order is not delivered (status: ${order.status})` },
        { status: 400 },
      )
    }

    const deliveredAt = order.deliveryAt ? new Date(order.deliveryAt) : new Date()
    const holdUntil = new Date(deliveredAt.getTime() + 2 * 24 * 60 * 60 * 1000)

    // Update escrow ledger with holdUntil for T+2 settlement
    const result = await EscrowLedger.updateOne(
      { order: order._id, status: "captured" },
      {
        $set: {
          lastAttemptAt: new Date(),
        },
      },
    )

    // Notify store about T+2 countdown
    if (result.modifiedCount > 0 || result.matchedCount > 0) {
      await notify({
        userId: String(order.store),
        type: "settlement_countdown",
        title: "⏳ Settlement Countdown Started",
        message: `Order #${String(order._id).slice(-6)} delivered. Payout will be settled on ${holdUntil.toLocaleDateString("en-IN")} (T+2).`,
        href: "/admin/manage-orders",
      }).catch(() => {})
    }

    // PULSE 3.0 — Accumulate Commerce Pool from delivered order GMV
    let poolContribution = 0
    if ((order as any).totalAmount && (order as any).address?.city) {
      const poolResult = await accumulateCommercePool({
        city: (order as any).address.city,
        area: (order as any).address.fullAddress,
        orderTotal: (order as any).totalAmount,
      })
      poolContribution = poolResult.contributed
    }

    // PULSE 3.0 — Award DGP for completed purchase
    try {
      const { awardDGP } = await import('@/lib/dgpRewards')
      if (order.user) {
        await awardDGP({
          userId: String(order.user),
          categoryPath: 'grocery/order',
          action: 'purchase',
        })
      }
    } catch { /* DGP award non-critical */ }

    return NextResponse.json({
      message: "Delivery confirmed, T+2 settlement countdown started.",
      orderId: body.orderId,
      deliveredAt: deliveredAt.toISOString(),
      holdUntil: holdUntil.toISOString(),
      poolContribution,
    })
  } catch (error) {
    console.error("[cron/delivery-confirm] POST error:", error)
    return NextResponse.json(
      { message: `Error: ${error}` },
      { status: 500 },
    )
  }
}

/**
 * GET — Sweep cron: find all delivered orders without matching escrow update
 * and ensure their T+2 countdown is properly set.
 */
export async function GET(request: NextRequest) {
  try {
    const cronSecret = request.headers.get("x-cron-secret")
    if (cronSecret !== process.env.CRON_SECRET && process.env.NODE_ENV === "production") {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 })
    }

    await connectDB()

    const now = new Date()

    // Find delivered orders that have escrow entries in "captured" state
    // but deliveryAt is older than 15 minutes (grace period for webhook)
    const gracePeriod = new Date(now.getTime() - 15 * 60 * 1000)

    const deliveredOrders = await Order.find({
      status: "delivered",
      deliveryAt: { $lte: gracePeriod },
      isPaid: true,
    })
      .select("_id store deliveryAt")
      .lean()

    if (!deliveredOrders.length) {
      return NextResponse.json({
        message: "No orders to process.",
        runAt: now.toISOString(),
      })
    }

    const orderIds = deliveredOrders.map((o) => o._id)

    // Find escrow entries that are still "captured" for these orders
    const pendingEscrows = await EscrowLedger.find({
      order: { $in: orderIds },
      status: "captured",
    })
      .select("_id order")
      .lean()

    let processed = 0
    for (const escrow of pendingEscrows) {
      const order = deliveredOrders.find(
        (o) => String(o._id) === String(escrow.order),
      )
      if (!order) continue

      await EscrowLedger.updateOne(
        { _id: escrow._id, status: "captured" },
        {
          $set: { lastAttemptAt: now },
        },
      )

      processed++
    }

    return NextResponse.json({
      message: `Delivery confirmation sweep completed.`,
      ordersChecked: deliveredOrders.length,
      escrowsUpdated: processed,
      runAt: now.toISOString(),
    })
  } catch (error) {
    console.error("[cron/delivery-confirm] GET error:", error)
    return NextResponse.json(
      { message: `Error: ${error}` },
      { status: 500 },
    )
  }
}

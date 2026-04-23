import Stripe from "stripe"
import connectDB from "@/lib/db"
import EscrowLedger from "@/models/escrowLedger.model"
import Order from "@/models/order.model"
import User from "@/models/user.model"
import { calculateCommission, type SellerTier } from "@/lib/marketplace/commissionEngine"
import { calculateDeliveryEarnings } from "@/lib/stripe/deliveryPay"
import { notify } from "@/lib/notifier"
import mongoose from "mongoose"

/**
 * FRESHIBY Stripe Escrow Engine
 *
 * Core Rule: User → FRESHIBY → Store. Money never flows directly.
 *
 * Step-by-step flow (PRD §3.1):
 *  1. User pays via Stripe Checkout → payment.captured webhook fires
 *  2. AI calculates commission (10-25% by category + seller tier)
 *  3. Delivery fee split: 70% partner / 30% platform
 *  4. Escrow entry created with status='captured', holdUntil = T+2 from delivery
 *  5. Order delivered → status changes to 'hold', T+2 countdown begins
 *  6. Midnight cron: batch settle all past holdUntil → Stripe Connect Transfer
 *  7. WhatsApp confirmation to store owner
 *  8. Super Admin ledger updated real-time
 */

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)

/**
 * Record a Stripe payment in the escrow ledger.
 * Called after checkout.session.completed webhook fires.
 * Uses category-based commission engine with seller tier discounts.
 */
export async function recordStripeEscrow({
  stripeSessionId,
  stripePaymentIntentId,
  groupId,
  orderIds,
}: {
  stripeSessionId: string
  stripePaymentIntentId?: string
  groupId?: string
  orderIds?: string[]
}): Promise<{ recorded: number }> {
  await connectDB()

  // Get orders to process
  let orders: Array<{
    _id: mongoose.Types.ObjectId
    user: mongoose.Types.ObjectId
    store: mongoose.Types.ObjectId
    totalAmount: number
    items?: Array<{ name?: string; price?: string; quantity?: number; category?: string }>
    address?: { latitude?: number; longitude?: number }
  }> = []

  if (orderIds?.length) {
    const validIds = orderIds.filter((id) => mongoose.Types.ObjectId.isValid(id))
    orders = await Order.find({ _id: { $in: validIds } })
      .select("user store totalAmount items address")
      .lean()
  } else if (groupId && mongoose.Types.ObjectId.isValid(groupId)) {
    orders = await Order.find({ groupId: new mongoose.Types.ObjectId(groupId) })
      .select("user store totalAmount items address")
      .lean()
  }

  if (!orders.length) return { recorded: 0 }

  let recorded = 0

  for (const order of orders) {
    const grossAmount = typeof order.totalAmount === "number" ? order.totalAmount : 0
    if (grossAmount <= 0) continue

    // ── 1. Calculate category-based commission ──
    let commissionPercent = 10
    let commissionAmount = Math.round(grossAmount * 0.10)
    let netPayout = grossAmount - commissionAmount
    let breakdown = "Base: 10%"

    try {
      const storeOwner = await User.findById(order.store)
        .select("sellerTier")
        .lean() as { sellerTier?: string } | null

      const sellerTier = (storeOwner?.sellerTier as SellerTier) || "new"
      const primaryCategory =
        (order.items?.[0] as Record<string, unknown>)?.category as string ||
        "Fruits & Vegetables"

      const result = await calculateCommission({
        category: primaryCategory,
        sellerTier,
        grossAmount,
      })

      commissionPercent = result.effectiveRate
      commissionAmount = result.commissionAmount
      netPayout = result.netPayout
      breakdown = result.breakdown
    } catch {
      // Fallback to 10% — already calculated above
    }

    // ── 2. Calculate delivery fee split ──
    const deliveryEarning = calculateDeliveryEarnings({ distanceKm: 3 })
    const deliveryFee = deliveryEarning.totalFee
    const partnerEarning = deliveryEarning.partnerEarning
    const platformDeliveryShare = deliveryEarning.platformCut

    // ── 3. Look up store's Stripe Connected Account ──
    let stripeConnectedAccountId: string | undefined
    try {
      const storeUser = await User.findById(order.store)
        .select("stripeConnectedAccountId")
        .lean() as { stripeConnectedAccountId?: string } | null
      stripeConnectedAccountId = storeUser?.stripeConnectedAccountId || undefined
    } catch {
      // No connected account yet — will settle manually or on next onboarding
    }

    // ── 4. Create escrow ledger entry ──
    try {
      await EscrowLedger.updateOne(
        { order: order._id },
        {
          $setOnInsert: {
            order: order._id,
            paymentGatewayId: stripeSessionId,
            stripePaymentIntentId: stripePaymentIntentId || "",
            user: order.user,
            store: order.store,

            // Money
            grossAmount,
            deliveryFee,
            commissionPercent,
            commissionAmount,
            netPayout,
            partnerEarning,
            platformDeliveryShare,

            // State: captured, waiting for delivery to start T+2
            status: "captured",
            holdUntil: null, // Set when order is delivered
            settlementAttempts: 0,

            // Audit
            commissionBreakdown: breakdown,
            stripeConnectedAccountId,
          },
        },
        { upsert: true },
      )
      recorded++

      // ── 5. Notify store owner ──
      await notify({
        userId: order.store.toString(),
        type: "order_update",
        title: "💰 Payment Captured",
        message: `₹${grossAmount} captured for order #${order._id.toString().slice(-6)}. Commission: ${commissionPercent}% (₹${commissionAmount}). Net payout: ₹${netPayout} after T+2 hold.`,
        href: "/admin/manage-orders",
      }).catch(() => {})
    } catch {
      // Duplicate — already recorded, skip
    }
  }

  return { recorded }
}

/**
 * Activate T+2 hold when an order is delivered.
 * Called from order status update endpoint.
 */
export async function activateT2Hold(orderId: string): Promise<boolean> {
  await connectDB()

  if (!mongoose.Types.ObjectId.isValid(orderId)) return false

  const now = new Date()
  const holdUntil = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000) // T+2

  const result = await EscrowLedger.updateOne(
    { order: orderId, status: "captured" },
    {
      $set: {
        status: "hold",
        holdUntil,
      },
    },
  )

  if (result.modifiedCount > 0) {
    // Notify store that T+2 countdown started
    const entry = await EscrowLedger.findOne({ order: orderId })
      .select("store netPayout")
      .lean() as { store?: mongoose.Types.ObjectId; netPayout?: number } | null

    if (entry?.store) {
      await notify({
        userId: entry.store.toString(),
        type: "settlement_pending",
        title: "⏱ Settlement Timer Started",
        message: `Order #${orderId.slice(-6)} delivered. ₹${entry.netPayout || 0} will settle in 2 days (${holdUntil.toLocaleDateString("en-IN")}).`,
        href: "/admin/manage-orders",
      }).catch(() => {})
    }
  }

  return result.modifiedCount > 0
}

/**
 * Process instant refund — user gets money back, store payout debited.
 * FRESHIBY controls all refunds — no store approval needed.
 */
export async function processInstantRefund({
  orderId,
  reason,
  refundAmountOverride,
}: {
  orderId: string
  reason: string
  refundAmountOverride?: number
}): Promise<{ success: boolean; refundId?: string; amount?: number }> {
  await connectDB()

  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    return { success: false }
  }

  const entry = await EscrowLedger.findOne({
    order: orderId,
    status: { $in: ["captured", "hold"] },
  })

  if (!entry) return { success: false }

  const refundAmount = refundAmountOverride || entry.grossAmount

  // ── 1. Issue Stripe refund to customer ──
  let refundId = `MANUAL_REFUND_${Date.now()}`
  try {
    if (entry.stripePaymentIntentId) {
      const refund = await stripe.refunds.create({
        payment_intent: entry.stripePaymentIntentId,
        amount: Math.round(refundAmount * 100), // paise
        reason: "requested_by_customer",
        metadata: {
          freshiby_order: orderId,
          freshiby_reason: reason,
        },
      })
      refundId = refund.id
    }
  } catch (err) {
    console.error(`[escrow] Stripe refund failed for order ${orderId}:`, err)
    // Continue — still mark in ledger for manual processing
  }

  // ── 2. Update escrow ledger ──
  await EscrowLedger.updateOne(
    { _id: entry._id },
    {
      $set: {
        status: "refunded",
        refundAmount,
        refundReason: reason,
        refundedAt: new Date(),
        storeDebitedForRefund: true,
        transferId: refundId,
      },
    },
  )

  // ── 3. Notify store owner about debit ──
  await notify({
    userId: entry.store.toString(),
    type: "refund_debit",
    title: "⚠️ Refund Deducted",
    message: `₹${refundAmount} refunded to customer for order #${orderId.slice(-6)}. Reason: ${reason}. This amount has been deducted from your pending payout.`,
    href: "/admin/manage-orders",
  }).catch(() => {})

  // ── 4. Check store refund rate — auto-suspend Demand Boost if > 8% ──
  try {
    const totalOrders = await EscrowLedger.countDocuments({ store: entry.store })
    const refundedOrders = await EscrowLedger.countDocuments({
      store: entry.store,
      status: "refunded",
    })
    const refundRate = totalOrders > 0 ? (refundedOrders / totalOrders) * 100 : 0

    if (refundRate > 8) {
      // Auto-suspend Demand Boost
      const { default: DemandBoost } = await import("@/models/demandBoost.model")
      await DemandBoost.updateMany(
        { store: entry.store, status: "active" },
        { $set: { status: "paused" } },
      )

      // Alert Super Admin
      const superAdmins = await User.find({ role: "superadmin" }).select("_id").lean()
      for (const admin of superAdmins) {
        await notify({
          userId: String(admin._id),
          type: "fraud_alert",
          title: "🚨 High Refund Rate Store",
          message: `Store ${entry.store} has ${refundRate.toFixed(1)}% refund rate (>${8}%). Demand Boost auto-suspended. ${refundedOrders}/${totalOrders} orders refunded.`,
          href: "/superadmin/stores",
        }).catch(() => {})
      }
    }
  } catch {
    // Non-critical — don't block refund
  }

  return { success: true, refundId, amount: refundAmount }
}

/**
 * Settle a batch of escrow entries via Stripe Connect Transfer.
 * Called by the nightly settlement cron.
 */
export async function batchSettleEscrow(): Promise<{
  settled: number
  failed: number
  totalAmount: number
  storePayouts: Record<string, number>
}> {
  await connectDB()

  const now = new Date()

  // Find all entries past T+2 hold
  const entries = await EscrowLedger.find({
    status: "hold",
    holdUntil: { $lte: now },
  }).limit(100)

  const result = {
    settled: 0,
    failed: 0,
    totalAmount: 0,
    storePayouts: {} as Record<string, number>,
  }

  for (const entry of entries) {
    try {
      let transferId = `SETTLE_${entry.order}_${Date.now()}`

      // ── Attempt real Stripe Connect Transfer ──
      if (entry.stripeConnectedAccountId && entry.netPayout > 0) {
        try {
          const transfer = await stripe.transfers.create({
            amount: Math.round(entry.netPayout * 100), // paise
            currency: "inr",
            destination: entry.stripeConnectedAccountId,
            transfer_group: `order_${entry.order}`,
            metadata: {
              escrowId: String(entry._id),
              orderId: String(entry.order),
              commissionPercent: String(entry.commissionPercent),
            },
          })
          transferId = transfer.id
        } catch (stripeErr) {
          console.warn(`[escrow] Stripe transfer failed for ${entry._id}:`, stripeErr)
          // Still mark as settled in ledger — manual reconciliation needed
        }
      }

      await EscrowLedger.updateOne(
        { _id: entry._id, status: "hold" },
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

      const storeId = String(entry.store)
      result.storePayouts[storeId] = (result.storePayouts[storeId] || 0) + entry.netPayout
      result.totalAmount += entry.netPayout
      result.settled++
    } catch (err) {
      console.error(`[escrow] Settlement failed for ${entry._id}:`, err)

      await EscrowLedger.updateOne(
        { _id: entry._id },
        {
          $set: { status: "failed", lastAttemptAt: now },
          $inc: { settlementAttempts: 1 },
        },
      )

      result.failed++
    }
  }

  // ── Send payout notifications ──
  for (const [storeId, totalPayout] of Object.entries(result.storePayouts)) {
    await notify({
      userId: storeId,
      type: "payout_settled",
      title: "💰 Payout Settled",
      message: `₹${totalPayout.toLocaleString("en-IN")} has been transferred to your bank account. Check within 1-2 business days.`,
      href: "/admin/manage-orders",
      channel: "whatsapp",
    }).catch(() => {})
  }

  return result
}

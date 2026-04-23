import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isSuperAdmin } from "@/lib/rbac"
import { checkMfa } from "@/lib/mfa/totp"
import { validate, manualSettleSchema } from "@/lib/validators/schemas"
import EscrowLedger from "@/models/escrowLedger.model"
import AdminAuditLog from "@/models/adminAuditLog.model"
import mongoose from "mongoose"
import { NextRequest, NextResponse } from "next/server"

/**
 * POST /api/superadmin/manual-settle/[orderId]
 * Super Admin force-settles a failed escrow transaction.
 * Requires MFA verification (if enabled).
 * Logs action to admin_audit_log.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ orderId: string }> },
) {
  try {
    const { orderId } = await params

    if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
      return NextResponse.json({ message: "Invalid order ID" }, { status: 400 })
    }

    await connectDB()
    const session = await auth()

    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: "Super Admin access required." }, { status: 403 })
    }

    // MFA check — manual settlement is a critical financial action
    const mfaToken = request.headers.get("x-mfa-token")
    const mfa = await checkMfa(session.user.id, mfaToken)
    if (mfa.rateLimited) {
      return NextResponse.json(
        { message: "Too many MFA attempts. Try again in 15 minutes." },
        { status: 429 },
      )
    }
    if (mfa.required && !mfa.valid) {
      return NextResponse.json(
        { message: "MFA verification required for manual settlement." },
        { status: 403 },
      )
    }

    const body = await request.json().catch(() => ({}))
    const parsed = validate(manualSettleSchema, body)
    if (!parsed.success) return parsed.response
    const { reason } = parsed.data

    // Find the escrow entry
    const escrow = await EscrowLedger.findOne({ order: orderId })
    if (!escrow) {
      return NextResponse.json({ message: "Escrow record not found for this order." }, { status: 404 })
    }

    if (escrow.status === "settled") {
      return NextResponse.json({ message: "Already settled." }, { status: 400 })
    }

    if (escrow.status === "refunded") {
      return NextResponse.json({ message: "Cannot settle a refunded transaction." }, { status: 400 })
    }

    // Mark as settled
    escrow.status = "settled"
    escrow.settledAt = new Date()
    escrow.transferId = `MANUAL_SA_${Date.now()}`
    await escrow.save()

    // Audit log
    await AdminAuditLog.create({
      actor: session.user.id,
      action: "manual_settlement",
      targetType: "EscrowLedger",
      targetId: escrow._id,
      details: {
        orderId,
        grossAmount: escrow.grossAmount,
        netPayout: escrow.netPayout,
        previousStatus: "failed",
        reason,
      },
      ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    })

    return NextResponse.json({
      message: "Settlement completed manually.",
      escrow: {
        orderId,
        netPayout: escrow.netPayout,
        status: escrow.status,
        settledAt: escrow.settledAt,
      },
    })
  } catch (error) {
    console.error("[superadmin/manual-settle] POST error:", error)
    return NextResponse.json(
      { message: `Error settling transaction: ${error}` },
      { status: 500 },
    )
  }
}

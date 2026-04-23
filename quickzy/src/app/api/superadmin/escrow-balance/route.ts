import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isSuperAdmin } from "@/lib/rbac"
import EscrowLedger from "@/models/escrowLedger.model"
import { NextResponse } from "next/server"

/**
 * GET /api/superadmin/escrow-balance
 * Live escrow balance — sum of captured - settled - refunded.
 * Super Admin only.
 */
export async function GET() {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: "Super Admin access required." }, { status: 403 })
    }

    const [result] = await EscrowLedger.aggregate([
      {
        $group: {
          _id: null,
          totalCaptured: {
            $sum: { $cond: [{ $eq: ["$status", "captured"] }, "$grossAmount", 0] },
          },
          totalSettled: {
            $sum: { $cond: [{ $eq: ["$status", "settled"] }, "$netPayout", 0] },
          },
          totalRefunded: {
            $sum: { $cond: [{ $eq: ["$status", "refunded"] }, "$grossAmount", 0] },
          },
          totalCommission: {
            $sum: { $cond: [{ $eq: ["$status", "settled"] }, "$commissionAmount", 0] },
          },
          totalFailed: {
            $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] },
          },
          pendingSettlementCount: {
            $sum: { $cond: [{ $eq: ["$status", "captured"] }, 1, 0] },
          },
          totalTransactions: { $sum: 1 },
        },
      },
    ])

    const data = result || {
      totalCaptured: 0,
      totalSettled: 0,
      totalRefunded: 0,
      totalCommission: 0,
      totalFailed: 0,
      pendingSettlementCount: 0,
      totalTransactions: 0,
    }

    const escrowBalance = data.totalCaptured - data.totalSettled - data.totalRefunded

    return NextResponse.json({
      escrowBalance,
      ...data,
      generatedAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error("[superadmin/escrow-balance] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching escrow balance: ${error}` },
      { status: 500 },
    )
  }
}

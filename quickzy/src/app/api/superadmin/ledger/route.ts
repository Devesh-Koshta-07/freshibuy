import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isSuperAdmin } from "@/lib/rbac"
import EscrowLedger from "@/models/escrowLedger.model"
import { NextRequest, NextResponse } from "next/server"

/**
 * GET /api/superadmin/ledger
 * Financial ledger — paginated escrow transactions with filters.
 * Query: page, limit, status (captured|settled|failed|refunded), storeId
 */
export async function GET(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: "Super Admin access required." }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const page = Math.max(1, Number(searchParams.get("page")) || 1)
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit")) || 25))
    const status = searchParams.get("status")?.trim()
    const storeId = searchParams.get("storeId")?.trim()
    const skip = (page - 1) * limit

    const filter: Record<string, unknown> = {}
    if (status && ["captured", "settled", "failed", "refunded"].includes(status)) {
      filter.status = status
    }
    if (storeId) {
      filter.store = storeId
    }

    const [items, total, summary] = await Promise.all([
      EscrowLedger.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("order", "orderId totalAmount status")
        .populate("user", "name email")
        .populate("store", "name storeName email")
        .lean(),
      EscrowLedger.countDocuments(filter),
      EscrowLedger.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            totalGross: { $sum: "$grossAmount" },
            totalCommission: { $sum: "$commissionAmount" },
            totalNet: { $sum: "$netPayout" },
            count: { $sum: 1 },
          },
        },
      ]),
    ])

    return NextResponse.json({
      items,
      total,
      page,
      pages: Math.ceil(total / limit),
      summary: summary[0] || { totalGross: 0, totalCommission: 0, totalNet: 0, count: 0 },
    })
  } catch (error) {
    console.error("[superadmin/ledger] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching ledger: ${error}` },
      { status: 500 },
    )
  }
}

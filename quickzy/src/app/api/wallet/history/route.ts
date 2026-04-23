import { auth } from "@/auth"
import connectDB from "@/lib/db"
import CreditWallet from "@/models/creditWallet.model"
import { NextRequest, NextResponse } from "next/server"

/**
 * GET /api/wallet/history
 * Transaction history for the authenticated user's wallet.
 * Query params: page, limit
 */
export async function GET(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const page = Math.max(1, Number(searchParams.get("page")) || 1)
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit")) || 20))

    const wallet = await CreditWallet.findOne({ user: session.user.id })
      .select("balance transactions")
      .lean()

    if (!wallet) {
      return NextResponse.json({
        balance: 0,
        transactions: [],
        total: 0,
        page,
        pages: 0,
      })
    }

    // Sort transactions by newest first and paginate
    const sorted = [...wallet.transactions].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )

    const start = (page - 1) * limit
    const paginated = sorted.slice(start, start + limit)

    return NextResponse.json({
      balance: wallet.balance,
      transactions: paginated,
      total: sorted.length,
      page,
      pages: Math.ceil(sorted.length / limit),
    })
  } catch (error) {
    console.error("[wallet/history] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching wallet history: ${error}` },
      { status: 500 },
    )
  }
}

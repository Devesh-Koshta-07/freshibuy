import { auth } from "@/auth"
import connectDB from "@/lib/db"
import CreditWallet from "@/models/creditWallet.model"
import { NextResponse } from "next/server"

/**
 * GET /api/wallet/balance
 * Returns current user's credit wallet balance.
 */
export async function GET() {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 })
    }

    // Find or create wallet
    let wallet = await CreditWallet.findOne({ user: session.user.id })
      .select("balance")
      .lean()

    if (!wallet) {
      wallet = await CreditWallet.create({ user: session.user.id, balance: 0, transactions: [] })
    }

    return NextResponse.json({ balance: wallet.balance })
  } catch (error) {
    console.error("[wallet/balance] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching wallet balance: ${error}` },
      { status: 500 },
    )
  }
}

import { auth } from "@/auth"
import connectDB from "@/lib/db"
import CreditWallet from "@/models/creditWallet.model"
import { NextRequest, NextResponse } from "next/server"

/**
 * POST /api/wallet/redeem
 * Apply credits at checkout — deducts from wallet balance.
 * Body: { amount, orderId }
 * Validates balance, skips expired credits.
 */
export async function POST(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 })
    }

    const body = await request.json()
    const { amount, orderId } = body

    const redeemAmount = Number(amount)
    if (!redeemAmount || redeemAmount <= 0) {
      return NextResponse.json({ message: "Invalid amount." }, { status: 400 })
    }

    if (!orderId) {
      return NextResponse.json({ message: "orderId is required." }, { status: 400 })
    }

    const wallet = await CreditWallet.findOne({ user: session.user.id })
    if (!wallet) {
      return NextResponse.json({ message: "No wallet found." }, { status: 404 })
    }

    // Calculate available balance (excluding expired credits)
    const now = new Date()
    let available = 0
    for (const tx of wallet.transactions) {
      if (tx.type === "credit") {
        // Skip expired credits (unless expiresAt is not set — e.g. Pro users)
        if (tx.expiresAt && new Date(tx.expiresAt) < now) continue
        available += tx.amount
      } else if (tx.type === "debit") {
        available -= tx.amount
      }
    }

    if (redeemAmount > available) {
      return NextResponse.json(
        { message: `Insufficient credits. Available: ₹${available}` },
        { status: 400 },
      )
    }

    // Deduct
    wallet.balance = Math.max(0, wallet.balance - redeemAmount)
    wallet.transactions.push({
      type: "debit",
      amount: redeemAmount,
      reason: `Redeemed at checkout`,
      orderId,
      createdAt: new Date(),
    } as any /* eslint-disable-line @typescript-eslint/no-explicit-any */)
    await wallet.save()

    return NextResponse.json({
      message: `Redeemed ₹${redeemAmount} from wallet.`,
      balance: wallet.balance,
    })
  } catch (error) {
    console.error("[wallet/redeem] POST error:", error)
    return NextResponse.json(
      { message: `Error redeeming credits: ${error}` },
      { status: 500 },
    )
  }
}

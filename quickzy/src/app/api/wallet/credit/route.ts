import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { isSuperAdmin } from '@/lib/rbac'
import { awardPlatformCredits } from '@/lib/walletRewards'

/**
 * POST /api/wallet/credit
 * Internal server-side only - awards credit rewards.
 * Only callable by superadmin or server-side code (internal API key).
 * Body: { userId, amount, reason, orderId? }
 */
export async function POST(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()

    const internalKey = request.headers.get('x-internal-key')
    const isInternal = internalKey === process.env.INTERNAL_API_KEY

    if (!isInternal && (!session?.user?.id || !isSuperAdmin(session.user.role))) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 403 })
    }

    const body = (await request.json()) as {
      userId?: string
      amount?: number
      reason?: string
      orderId?: string
    }

    if (!body.userId || !body.amount || !body.reason?.trim()) {
      return NextResponse.json(
        { message: 'userId, amount, and reason are required.' },
        { status: 400 },
      )
    }

    const creditAmount = Number(body.amount)
    if (creditAmount <= 0 || creditAmount > 10000) {
      return NextResponse.json(
        { message: 'Amount must be between 1 and 10000.' },
        { status: 400 },
      )
    }

    const reward = await awardPlatformCredits({
      userId: body.userId,
      amount: creditAmount,
      reason: body.reason.trim(),
      orderId: body.orderId || undefined,
    })

    return NextResponse.json({
      message: `Credited ₹${reward.creditedAmount} to wallet.`,
      creditedAmount: reward.creditedAmount,
      multiplier: reward.multiplier,
    })
  } catch (error) {
    console.error('[wallet/credit] POST error:', error)
    return NextResponse.json(
      { message: `Error crediting wallet: ${error}` },
      { status: 500 },
    )
  }
}

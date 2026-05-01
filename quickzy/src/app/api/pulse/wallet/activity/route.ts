import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import connectDB from '@/lib/db'
import DgpWallet from '@/models/dgpWallet.model'

/**
 * GET /api/pulse/wallet/activity
 * Returns the user's DGP earning activity log (most recent first).
 */
export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })

    await connectDB()

    // Find wallet and return the rewards log
    const wallet = await DgpWallet.findOne({ userId: session.user.id }).lean()

    if (!wallet || !wallet.rewardsLog?.length) {
      return NextResponse.json({ entries: [] })
    }

    const entries = (wallet.rewardsLog as any[])
      .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 50)
      .map((e: any) => ({
        _id: e._id?.toString() ?? String(Math.random()),
        action: e.action ?? 'unknown',
        dgpEarned: e.dgpEarned ?? 0,
        categoryPath: e.categoryPath ?? '',
        details: e.details ?? '',
        createdAt: e.createdAt?.toISOString?.() ?? new Date().toISOString(),
      }))

    return NextResponse.json({ entries })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch activity'
    return NextResponse.json({ message }, { status: 500 })
  }
}

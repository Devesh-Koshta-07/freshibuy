import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import connectDB from '@/lib/db'
import DgpWallet from '@/models/dgpWallet.model'
import { getCurrentQuarter } from '@/lib/dgpRewards'

/**
 * GET /api/pulse/dividends
 * Returns the user's dividend history and upcoming estimates.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    await connectDB()
    const userId = session.user.id

    // Get all quarters this user has DGP in
    const allEntries = await DgpWallet.find({ user: userId })
      .select('quarter balance lifetimeBalance categoryPath')
      .sort({ quarter: -1 })
      .lean()

    // Group by quarter
    const quarterMap: Record<string, { totalDgp: number; categories: string[] }> = {}
    for (const e of allEntries) {
      if (!quarterMap[e.quarter]) {
        quarterMap[e.quarter] = { totalDgp: 0, categories: [] }
      }
      quarterMap[e.quarter].totalDgp += e.balance || 0
      quarterMap[e.quarter].categories.push(e.categoryPath)
    }

    const currentQuarter = getCurrentQuarter()
    const quarters = Object.entries(quarterMap).map(([q, data]) => ({
      quarter: q,
      dgp: data.totalDgp,
      categoryCount: [...new Set(data.categories)].length,
      isCurrent: q === currentQuarter,
    }))

    void req.url
    return NextResponse.json({ quarters, currentQuarter })
  } catch (error) {
    console.error('[pulse/dividends] Error:', error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}

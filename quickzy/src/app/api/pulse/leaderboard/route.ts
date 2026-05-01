import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import connectDB from '@/lib/db'
import DgpWallet from '@/models/dgpWallet.model'
import User from '@/models/user.model'
import { getCurrentQuarter } from '@/lib/dgpRewards'

/**
 * GET /api/pulse/leaderboard
 * Returns the top 25 DGP holders for the current quarter.
 * Requires authentication.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    await connectDB()
    const quarter = getCurrentQuarter()

    const topHolders = await DgpWallet.aggregate([
      { $match: { quarter } },
      {
        $group: {
          _id: '$user',
          totalDgp: { $sum: '$balance' },
          topCategory: { $first: '$categoryPath' },
          maxBalance: { $max: '$balance' },
        },
      },
      { $sort: { totalDgp: -1 } },
      { $limit: 25 },
    ])

    // Fetch usernames
    const userIds = topHolders.map((h) => h._id)
    const users = await User.find({ _id: { $in: userIds } })
      .select('_id name username')
      .lean()
    const userMap = new Map(users.map((u: any) => [String(u._id), u.name || u.username || 'Anonymous']))

    void req.url
    return NextResponse.json({
      quarter,
      leaders: topHolders.map((h, i) => ({
        rank: i + 1,
        userId: String(h._id),
        username: userMap.get(String(h._id)) || 'Anonymous',
        totalDgp: h.totalDgp,
        topCategory: h.topCategory || 'grocery/general',
      })),
    })
  } catch (error) {
    console.error('[pulse/leaderboard] Error:', error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}

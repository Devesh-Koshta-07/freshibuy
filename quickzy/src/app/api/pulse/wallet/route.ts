import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import connectDB from '@/lib/db'
import DgpWallet from '@/models/dgpWallet.model'
import DemandCluster from '@/models/demandCluster.model'
import CommercePool from '@/models/commercePool.model'
import { getCurrentQuarter } from '@/lib/dgpRewards'

/**
 * GET /api/pulse/wallet
 * Aggregate the authenticated user's PULSE wallet data:
 *  - Total DGP points (current quarter + lifetime)
 *  - Category-level breakdown
 *  - Clusters this user contributed to
 *  - Commerce Pool dividends available
 */
export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    await connectDB()
    const userId = session.user.id
    const quarter = getCurrentQuarter()

    // DGP points by category (current quarter)
    const dgpEntries = await DgpWallet.find({ user: userId, quarter })
      .select('categoryPath balance lifetimeBalance')
      .lean()

    const totalDgp = dgpEntries.reduce((s, e) => s + (e.balance || 0), 0)
    const lifetimeDgp = dgpEntries.reduce((s, e) => s + (e.lifetimeBalance || 0), 0)

    // Clusters user has contributed to
    const clusters = await DemandCluster.find({
      contributorIds: userId,
      status: { $in: ['active', 'broadcast', 'won', 'fulfilled'] },
    })
      .select('categoryPath city area signalCount priceCeiling status isFlashCell createdAt')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean()

    // Commerce Pool dividends for user's areas
    const userAreas = [...new Set(clusters.map((c) => c.area).filter(Boolean))]
    const userCities = [...new Set(clusters.map((c) => c.city))]

    let poolDividend = 0
    if (userCities.length > 0) {
      const pools = await CommercePool.find({
        city: { $in: userCities },
        quarter,
        status: 'distributing',
      }).lean()

      // Simple dividend calculation: user's DGP share of pool
      for (const pool of pools) {
        const totalPoolDgp = await DgpWallet.aggregate([
          {
            $match: {
              quarter,
              categoryPath: { $regex: `^grocery/` },
            },
          },
          { $group: { _id: null, total: { $sum: '$balance' } } },
        ])
        const communityTotal = totalPoolDgp[0]?.total || 1
        const userShare = totalDgp / communityTotal
        poolDividend += (pool.poolAmount - pool.adminReserve) * userShare
      }
    }

    // Suppress unavailable in search params
    void req.url

    return NextResponse.json({
      quarter,
      totalDgp,
      lifetimeDgp,
      categories: dgpEntries.map((e) => ({
        categoryPath: e.categoryPath,
        dgp: e.balance,
        lifetime: e.lifetimeBalance,
      })),
      clusters: clusters.map((c) => ({
        id: c._id,
        categoryPath: c.categoryPath,
        city: c.city,
        area: c.area,
        signals: c.signalCount,
        priceCeiling: c.priceCeiling,
        status: c.status,
        isFlashCell: c.isFlashCell,
        createdAt: c.createdAt,
      })),
      poolDividend: Math.round(poolDividend * 100) / 100,
      userAreas,
    })
  } catch (error) {
    console.error('[pulse/wallet] Error:', error)
    return NextResponse.json({ message: `Failed to load PULSE wallet: ${error}` }, { status: 500 })
  }
}

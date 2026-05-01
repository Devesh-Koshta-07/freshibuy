import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import connectDB from '@/lib/db'
import DemandCluster from '@/models/demandCluster.model'
import SupplyBid from '@/models/supplyBid.model'
import CommercePool from '@/models/commercePool.model'
import DgpWallet from '@/models/dgpWallet.model'
import { getCurrentQuarter } from '@/lib/dgpRewards'
import { isSuperAdmin } from '@/lib/rbac'

/**
 * GET /api/pulse/admin/stats
 * Superadmin-only analytics for the entire PULSE network.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: 'Superadmin access required' }, { status: 403 })
    }

    await connectDB()
    const quarter = getCurrentQuarter()

    const [
      totalClusters,
      activeClusters,
      broadcastClusters,
      wonClusters,
      fulfilledClusters,
      expiredClusters,
      totalBids,
      wonBids,
      totalDgpAgg,
      poolAgg,
    ] = await Promise.all([
      DemandCluster.countDocuments(),
      DemandCluster.countDocuments({ status: 'active' }),
      DemandCluster.countDocuments({ status: 'broadcast' }),
      DemandCluster.countDocuments({ status: 'won' }),
      DemandCluster.countDocuments({ status: 'fulfilled' }),
      DemandCluster.countDocuments({ status: 'expired' }),
      SupplyBid.countDocuments(),
      SupplyBid.countDocuments({ status: 'won' }),
      DgpWallet.aggregate([
        { $match: { quarter } },
        { $group: { _id: null, total: { $sum: '$balance' }, users: { $addToSet: '$user' } } },
      ]),
      CommercePool.aggregate([
        { $match: { quarter } },
        {
          $group: {
            _id: null,
            totalGmv: { $sum: '$totalGmv' },
            totalPool: { $sum: '$poolAmount' },
            totalReserve: { $sum: '$adminReserve' },
          },
        },
      ]),
    ])

    const dgpData = totalDgpAgg[0] || { total: 0, users: [] }
    const poolData = poolAgg[0] || { totalGmv: 0, totalPool: 0, totalReserve: 0 }

    // Top clusters by signals
    const topClusters = await DemandCluster.find({ status: { $in: ['active', 'broadcast', 'won'] } })
      .sort({ signalCount: -1 })
      .limit(10)
      .select('categoryPath city area signalCount priceCeiling status isFlashCell')
      .lean()

    void req.url
    return NextResponse.json({
      quarter,
      clusters: {
        total: totalClusters,
        active: activeClusters,
        broadcast: broadcastClusters,
        won: wonClusters,
        fulfilled: fulfilledClusters,
        expired: expiredClusters,
      },
      bids: { total: totalBids, won: wonBids },
      dgp: { totalPoints: dgpData.total, uniqueUsers: dgpData.users?.length || 0 },
      pool: {
        totalGmv: poolData.totalGmv,
        poolAmount: poolData.totalPool,
        adminReserve: poolData.totalReserve,
        distributable: Math.round((poolData.totalPool - poolData.totalReserve) * 100) / 100,
      },
      topClusters: topClusters.map((c) => ({
        id: c._id,
        categoryPath: c.categoryPath,
        city: c.city,
        area: c.area,
        signals: c.signalCount,
        priceCeiling: c.priceCeiling,
        status: c.status,
        isFlashCell: c.isFlashCell,
      })),
    })
  } catch (error) {
    console.error('[pulse/admin/stats] Error:', error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}

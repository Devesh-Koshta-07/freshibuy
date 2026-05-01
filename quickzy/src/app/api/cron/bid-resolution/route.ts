import { NextRequest, NextResponse } from 'next/server'
import connectDB from '@/lib/db'
import DemandCluster from '@/models/demandCluster.model'
import SupplyBid from '@/models/supplyBid.model'
import SiteSetting from '@/models/siteSetting.model'
import { notify } from '@/lib/notifier'

/**
 * GET /api/cron/bid-resolution
 *
 * Cron job that resolves bids on broadcast clusters:
 * 1. Find clusters where bid window has expired (broadcastAt + bid_window_hours)
 * 2. Select the winning bid (lowest bidScore)
 * 3. Mark losing bids, notify winner
 * 4. Transition cluster to 'won'
 */
export async function GET(request: NextRequest) {
  try {
    const cronSecret = request.headers.get('x-cron-secret')
    if (cronSecret !== process.env.CRON_SECRET && process.env.NODE_ENV === 'production') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    await connectDB()

    const windowSetting = (await SiteSetting.findOne({ key: 'pulse.bid_window_hours' }).lean()) as
      | { value?: string }
      | null
    const bidWindowHours = Number(windowSetting?.value) || 24

    const cutoff = new Date(Date.now() - bidWindowHours * 60 * 60 * 1000)

    // Find broadcast clusters whose bid window has closed
    const readyClusters = await DemandCluster.find({
      status: 'broadcast',
      broadcastAt: { $lte: cutoff },
    })

    let resolved = 0
    let expired = 0

    for (const cluster of readyClusters) {
      const bids = await SupplyBid.find({
        cluster: cluster._id,
        status: 'submitted',
      }).sort({ bidScore: 1 }) // lower score = better

      if (bids.length === 0) {
        // No bids — expire the cluster
        cluster.status = 'expired'
        await cluster.save()
        expired++
        continue
      }

      // Winner = lowest bidScore
      const winner = bids[0]
      winner.status = 'won'
      await winner.save()

      // Mark all others as lost
      await SupplyBid.updateMany(
        { cluster: cluster._id, status: 'submitted', _id: { $ne: winner._id } },
        { $set: { status: 'lost' } },
      )

      // Update cluster
      cluster.status = 'won'
      cluster.winningBidId = winner._id
      await cluster.save()

      // Notify winning seller
      await notify({
        userId: winner.seller.toString(),
        type: 'bid_won',
        title: '🎉 You won a Supply Cell bid!',
        message: `Your bid of ₹${winner.unitPrice}/unit for ${cluster.categoryPath} in ${cluster.city} was selected. Deliver within ${winner.deliveryHours}h.`,
        href: '/admin/demand-feed',
      }).catch(() => {})

      // Notify all contributors that a deal is live + award DGP fulfillment bonus
      for (const userId of cluster.contributorIds.slice(0, 100)) {
        await notify({
          userId: userId.toString(),
          type: 'deal_live',
          title: '🛒 Your demand created a deal!',
          message: `A seller is now fulfilling "${cluster.categoryPath.replace('grocery/', '')}" at ₹${winner.unitPrice}. You made this happen!`,
          href: '/demand',
        }).catch(() => {})

        // PULSE 3.0 — Award DGP fulfillment bonus (+25)
        try {
          const { awardDGP } = await import('@/lib/dgpRewards')
          await awardDGP({
            userId: userId.toString(),
            categoryPath: cluster.categoryPath,
            action: 'fulfillment_bonus',
          })
        } catch { /* non-critical */ }
      }

      // PULSE 3.0 — Socket.io real-time event
      try {
        const socketUrl = process.env.NEXT_PUBLIC_SOCKET_SERVER
        if (socketUrl) {
          await fetch(`${socketUrl}/notify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              event: 'pulse:cluster:won',
              room: 'role:user',
              data: {
                clusterId: cluster._id,
                categoryPath: cluster.categoryPath,
                city: cluster.city,
                area: cluster.area,
                winnerPrice: winner.unitPrice,
                winnerDeliveryHours: winner.deliveryHours,
                signals: cluster.signalCount,
                isFlashCell: cluster.isFlashCell,
                resolvedAt: new Date().toISOString(),
              },
            }),
          }).catch(() => {})
        }
      } catch { /* socket emit non-critical */ }

      resolved++
    }

    return NextResponse.json({
      message: 'Bid resolution completed',
      resolved,
      expired,
      runAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[cron/bid-resolution] Error:', error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}

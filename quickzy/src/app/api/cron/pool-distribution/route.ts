import { NextRequest, NextResponse } from 'next/server'
import connectDB from '@/lib/db'
import DgpWallet from '@/models/dgpWallet.model'
import CommercePool from '@/models/commercePool.model'
import CreditWallet from '@/models/creditWallet.model'
import { getCurrentQuarter } from '@/lib/dgpRewards'
import { notify } from '@/lib/notifier'

/**
 * GET /api/cron/pool-distribution
 *
 * Quarterly Commerce Pool dividend distribution.
 * Distributes pool funds to DGP holders proportional to their DGP balance.
 * Pool is split: 95% to DGP holders, 5% admin reserve (already tracked).
 *
 * Runs once at end of quarter (or manually via workflow_dispatch).
 */
export async function GET(request: NextRequest) {
  try {
    const cronSecret = request.headers.get('x-cron-secret')
    if (cronSecret !== process.env.CRON_SECRET && process.env.NODE_ENV === 'production') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    await connectDB()

    const quarter = getCurrentQuarter()

    // Find pools ready for distribution
    const pools = await CommercePool.find({
      quarter,
      status: 'accumulating',
      poolAmount: { $gt: 0 },
    })

    if (!pools.length) {
      return NextResponse.json({
        message: 'No pools ready for distribution',
        quarter,
        runAt: new Date().toISOString(),
      })
    }

    let totalDistributed = 0
    let usersRewarded = 0

    for (const pool of pools) {
      const distributable = pool.poolAmount - pool.adminReserve
      if (distributable <= 0) continue

      // Get all DGP holders for this quarter
      const dgpHolders = await DgpWallet.find({ quarter, balance: { $gt: 0 } })
        .select('user balance')
        .lean()

      if (!dgpHolders.length) continue

      const totalDgp = dgpHolders.reduce((s, h) => s + (h.balance || 0), 0)
      if (totalDgp <= 0) continue

      // Distribute proportionally
      for (const holder of dgpHolders) {
        const share = (holder.balance / totalDgp) * distributable
        const rounded = Math.round(share * 100) / 100
        if (rounded < 0.01) continue

        // Credit to their wallet
        await CreditWallet.findOneAndUpdate(
          { user: holder.user },
          {
            $inc: { balance: rounded },
            $push: {
              transactions: {
                type: 'credit',
                amount: rounded,
                reason: `Commerce Pool dividend (${quarter}) — ${pool.city}${pool.area ? `, ${pool.area}` : ''}`,
              },
            },
          },
          { upsert: true },
        )

        await notify({
          userId: holder.user.toString(),
          type: 'dividend',
          title: '💰 Commerce Dividend Received!',
          message: `You earned ₹${rounded.toFixed(2)} from the ${pool.city} Commerce Pool this quarter.`,
          href: '/user/wallet',
        }).catch(() => {})

        usersRewarded++
        totalDistributed += rounded
      }

      pool.status = 'distributed'
      pool.distributedAt = new Date()
      await pool.save()
    }

    return NextResponse.json({
      message: 'Pool distribution completed',
      quarter,
      poolsProcessed: pools.length,
      totalDistributed: Math.round(totalDistributed * 100) / 100,
      usersRewarded,
      runAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[cron/pool-distribution] Error:', error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}

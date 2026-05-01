import { NextRequest, NextResponse } from 'next/server'
import connectDB from '@/lib/db'
import DemandCluster from '@/models/demandCluster.model'
import DemandRequest from '@/models/demandRequest.model'
import SiteSetting from '@/models/siteSetting.model'
import { notify } from '@/lib/notifier'

/**
 * GET /api/cron/flash-cell
 *
 * Detects Flash Cells — categories with 20+ demand signals in the last 2 hours.
 * These bypass the normal cluster threshold and go directly to 'broadcast' status.
 */
export async function GET(request: NextRequest) {
  try {
    const cronSecret = request.headers.get('x-cron-secret')
    if (cronSecret !== process.env.CRON_SECRET && process.env.NODE_ENV === 'production') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    await connectDB()

    const flashSetting = (await SiteSetting.findOne({ key: 'pulse.flash_cell_threshold' }).lean()) as
      | { value?: string }
      | null
    const flashThreshold = Number(flashSetting?.value) || 20

    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000)

    // Aggregate recent demand requests by category+city
    const recentSignals = await DemandRequest.aggregate([
      {
        $match: {
          createdAt: { $gte: twoHoursAgo },
          status: { $in: ['open', 'trending', 'high_demand'] },
        },
      },
      {
        $group: {
          _id: {
            category: { $toLower: { $ifNull: ['$category', 'other'] } },
            city: { $toLower: { $ifNull: ['$city', 'unknown'] } },
          },
          signalCount: { $sum: '$upvoteCount' },
          contributors: { $addToSet: '$user' },
          maxPrice: { $max: '$priceRange.max' },
        },
      },
      { $match: { signalCount: { $gte: flashThreshold } } },
    ])

    let flashCellsCreated = 0

    for (const signal of recentSignals) {
      const categoryPath = `grocery/${signal._id.category.replace(/\s+/g, '-')}`
      const city = signal._id.city

      // Check if flash cell already exists
      const existing = await DemandCluster.findOne({
        categoryPath,
        city,
        isFlashCell: true,
        status: { $in: ['active', 'broadcast'] },
        createdAt: { $gte: twoHoursAgo },
      })

      if (existing) continue

      const cluster = await DemandCluster.create({
        categoryPath,
        city,
        signalCount: signal.signalCount,
        priceCeiling: signal.maxPrice || 500,
        status: 'broadcast', // Flash cells skip 'active', go straight to broadcast
        isFlashCell: true,
        broadcastAt: new Date(),
        contributorIds: signal.contributors.slice(0, 500),
        expiryAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24h TTL for flash cells
      })

      flashCellsCreated++

      // Notify contributors
      for (const userId of signal.contributors.slice(0, 50)) {
        await notify({
          userId: userId.toString(),
          type: 'flash_cell',
          title: '⚡ Flash Cell Triggered!',
          message: `"${signal._id.category}" is surging in ${city} — ${signal.signalCount} signals in 2 hours. Sellers are being notified NOW.`,
          href: '/demand',
        }).catch(() => {})
      }
    }

    return NextResponse.json({
      message: 'Flash Cell detection completed',
      flashCellsCreated,
      signalsChecked: recentSignals.length,
      threshold: flashThreshold,
      runAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[cron/flash-cell] Error:', error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}

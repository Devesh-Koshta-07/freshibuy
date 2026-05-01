import { NextRequest, NextResponse } from 'next/server'
import connectDB from '@/lib/db'
import DemandCluster from '@/models/demandCluster.model'

/**
 * GET /api/pulse/clusters
 * Public endpoint — returns active/broadcast clusters for a given city.
 * Used by the demand signal panel and community deals section.
 */
export async function GET(req: NextRequest) {
  try {
    await connectDB()

    const { searchParams } = new URL(req.url)
    const city = searchParams.get('city') || ''
    const statusFilter = searchParams.get('status') || 'active,broadcast,won'
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '20')))

    const filter: Record<string, unknown> = {
      status: { $in: statusFilter.split(',').map((s) => s.trim()) },
    }
    if (city) filter.city = { $regex: city, $options: 'i' }

    const clusters = await DemandCluster.find(filter)
      .sort({ signalCount: -1, createdAt: -1 })
      .limit(limit)
      .select(
        'categoryPath city area signalCount priceCeiling status isFlashCell broadcastAt expiryAt createdAt',
      )
      .lean()

    return NextResponse.json({
      clusters: clusters.map((c) => ({
        id: c._id,
        categoryPath: c.categoryPath,
        city: c.city,
        area: c.area,
        signals: c.signalCount,
        priceCeiling: c.priceCeiling,
        status: c.status,
        isFlashCell: c.isFlashCell,
        broadcastAt: c.broadcastAt,
        expiryAt: c.expiryAt,
        createdAt: c.createdAt,
      })),
      total: clusters.length,
    })
  } catch (error) {
    console.error('[pulse/clusters] Error:', error)
    return NextResponse.json({ message: `Failed to load clusters: ${error}` }, { status: 500 })
  }
}

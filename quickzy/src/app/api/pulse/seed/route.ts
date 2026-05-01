import { NextRequest, NextResponse } from 'next/server'
import connectDB from '@/lib/db'
import SiteSetting from '@/models/siteSetting.model'

/**
 * POST /api/pulse/seed
 *
 * Seeds all PULSE 3.0 SiteSettings keys.
 * Safe to call multiple times — uses upsert so existing values are NOT overwritten.
 *
 * In production, requires CRON_SECRET header.
 * In development, open access.
 */

const PULSE_DEFAULTS: { key: string; value: string; description: string }[] = [
  // ── DGP Awards ──
  { key: 'pulse.dgp_request',          value: '40',   description: 'DGP awarded per demand request submission' },
  { key: 'pulse.dgp_upvote',           value: '8',    description: 'DGP awarded per upvote on a demand request' },
  { key: 'pulse.dgp_browse',           value: '2',    description: 'DGP awarded per browse signal (category page visit)' },
  { key: 'pulse.dgp_purchase',         value: '10',   description: 'DGP awarded per purchase from a Supply Cell deal' },
  { key: 'pulse.dgp_fulfillment_bonus', value: '25',  description: 'DGP bonus when demand request gets fulfilled' },

  // ── Cluster Formation ──
  { key: 'pulse.cluster_threshold',    value: '50',   description: 'Minimum signals to form a Supply Cell (demand cluster)' },
  { key: 'pulse.flash_cell_threshold', value: '20',   description: 'Signals within 2hrs to trigger a Flash Cell' },
  { key: 'pulse.cluster_ttl_hours',    value: '72',   description: 'Hours before an unfulfilled cluster expires' },

  // ── Commerce Pool ──
  { key: 'pulse.pool_rate',            value: '0.02', description: 'Commerce Pool contribution rate (fraction of order GMV)' },
  { key: 'pulse.pool_admin_reserve_pct', value: '0.05', description: 'Admin reserve from pool contributions (fraction)' },

  // ── Supply Bid ──
  { key: 'pulse.bid_deposit_pct',      value: '0.10', description: 'Commitment deposit as fraction of bid value' },
  { key: 'pulse.bid_window_hours',     value: '24',   description: 'Hours the bid window stays open after cluster broadcast' },
  { key: 'pulse.bid_weight_price',     value: '0.50', description: 'Bid score weight for price competitiveness' },
  { key: 'pulse.bid_weight_speed',     value: '0.30', description: 'Bid score weight for delivery speed' },
  { key: 'pulse.bid_weight_srs',       value: '0.20', description: 'Bid score weight for Seller Reliability Score' },
]

export async function POST(request: NextRequest) {
  try {
    const cronSecret = request.headers.get('x-cron-secret')
    if (cronSecret !== process.env.CRON_SECRET && process.env.NODE_ENV === 'production') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    await connectDB()

    let created = 0
    let skipped = 0

    for (const entry of PULSE_DEFAULTS) {
      const result = await SiteSetting.updateOne(
        { key: entry.key },
        { $setOnInsert: { key: entry.key, value: entry.value } },
        { upsert: true },
      )
      if (result.upsertedCount > 0) {
        created++
      } else {
        skipped++
      }
    }

    return NextResponse.json({
      message: 'PULSE settings seeded.',
      created,
      skipped,
      total: PULSE_DEFAULTS.length,
      settings: PULSE_DEFAULTS.map((s) => ({ key: s.key, value: s.value, description: s.description })),
    })
  } catch (error) {
    console.error('[pulse/seed] Error:', error)
    return NextResponse.json({ message: `Seed error: ${error}` }, { status: 500 })
  }
}

/**
 * GET /api/pulse/seed
 * Read-only — shows all PULSE keys and their current DB values.
 */
export async function GET(request: NextRequest) {
  try {
    const cronSecret = request.headers.get('x-cron-secret')
    if (cronSecret !== process.env.CRON_SECRET && process.env.NODE_ENV === 'production') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    await connectDB()

    const keys = PULSE_DEFAULTS.map((d) => d.key)
    const docs = await SiteSetting.find({ key: { $in: keys } }).lean()
    const docMap = new Map(docs.map((d: any) => [d.key, d.value]))

    const settings = PULSE_DEFAULTS.map((d) => ({
      key: d.key,
      defaultValue: d.value,
      currentValue: docMap.get(d.key) ?? '(not set)',
      description: d.description,
    }))

    return NextResponse.json({ settings })
  } catch (error) {
    console.error('[pulse/seed GET] Error:', error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}

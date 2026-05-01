import { NextRequest, NextResponse } from 'next/server'

import connectDB from '@/lib/db'
import { notify } from '@/lib/notifier'
import DemandCluster from '@/models/demandCluster.model'
import DemandRequest from '@/models/demandRequest.model'
import DemandNotification from '@/models/demandNotification.model'
import SiteSetting from '@/models/siteSetting.model'
import User from '@/models/user.model'

const safeText = (value: unknown) => (typeof value === 'string' ? value.trim().toLowerCase() : '')

const matchesDemandToStore = (
  demand: { city?: string; area?: string },
  store: {
    storeProfile?: { address?: string }
    addresses?: Array<{ city?: string; fullAddress?: string }>
  },
) => {
  const demandCity = safeText(demand.city)
  const demandArea = safeText(demand.area)
  const storeAddress = safeText(store.storeProfile?.address)
  const userAddress = store.addresses?.map((entry) => safeText(entry.fullAddress)).join(' ') ?? ''
  const userCity = store.addresses?.map((entry) => safeText(entry.city)).join(' ') ?? ''
  const searchText = `${storeAddress} ${userAddress} ${userCity}`.trim()

  if (!searchText) return false
  if (demandArea && searchText.includes(demandArea)) return true
  if (demandCity && searchText.includes(demandCity)) return true
  return false
}

/**
 * GET /api/cron/demand-threshold
 *
 * PULSE 3.0 — upgraded cron.
 * 1. Original behaviour: notify matching stores when demand passes threshold.
 * 2. NEW: Auto-form DemandClusters when signal count >= cluster threshold (50 by default).
 *    Groups demand by category + city + area and creates Supply Cells.
 */
export async function GET(request: NextRequest) {
  try {
    const cronSecret = request.headers.get('x-cron-secret')
    if (cronSecret !== process.env.CRON_SECRET && process.env.NODE_ENV === 'production') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    await connectDB()

    const thresholdSetting = (await SiteSetting.findOne({ key: 'demand.threshold_upvotes' }).lean()) as
      | { value?: string }
      | null
    const threshold = Number(thresholdSetting?.value) || 50

    const clusterThresholdSetting = (await SiteSetting.findOne({ key: 'pulse.cluster_threshold' }).lean()) as
      | { value?: string }
      | null
    const clusterThreshold = Number(clusterThresholdSetting?.value) || 50

    const engineEnabled = (await SiteSetting.findOne({ key: 'demand.engine_enabled' }).lean()) as
      | { value?: string }
      | null
    if (engineEnabled?.value === 'false') {
      return NextResponse.json({ message: 'Demand engine is disabled.', notificationsSent: 0 })
    }

    const highDemandRequests = await DemandRequest.find({
      upvoteCount: { $gte: threshold },
      status: { $in: ['open', 'trending', 'high_demand'] },
    })
      .select('_id productName category city area upvoteCount priceRange user')
      .lean()

    let notificationsSent = 0
    let clustersFormed = 0

    // ─── PULSE 3.0: Aggregate by category+city+area to form clusters ───
    const signalGroups: Record<
      string,
      {
        categoryPath: string
        city: string
        area: string
        signals: typeof highDemandRequests
        priceCeilings: number[]
        contributors: Set<string>
      }
    > = {}

    for (const demand of highDemandRequests) {
      const cat = safeText(demand.category) || 'other'
      const city = safeText(demand.city) || 'unknown'
      const area = safeText(demand.area) || ''
      const key = `${cat}|${city}|${area}`

      if (!signalGroups[key]) {
        signalGroups[key] = {
          categoryPath: `grocery/${cat.replace(/\s+/g, '-')}`,
          city,
          area,
          signals: [],
          priceCeilings: [],
          contributors: new Set(),
        }
      }
      signalGroups[key].signals.push(demand)
      if (demand.priceRange?.max) {
        signalGroups[key].priceCeilings.push(Number(demand.priceRange.max))
      }
      if (demand.user) {
        signalGroups[key].contributors.add(demand.user.toString())
      }
    }

    // Form clusters where signal count meets threshold
    for (const group of Object.values(signalGroups)) {
      const totalSignals = group.signals.reduce((s, d) => s + (d.upvoteCount ?? 0), 0)
      if (totalSignals < clusterThreshold) continue

      // Check if cluster already exists
      const existingCluster = await DemandCluster.findOne({
        categoryPath: group.categoryPath,
        city: group.city,
        area: group.area || { $in: [null, ''] },
        status: { $in: ['forming', 'active', 'broadcast'] },
      })

      if (existingCluster) {
        // Update signal count on existing cluster
        existingCluster.signalCount = totalSignals
        existingCluster.contributorIds = [...group.contributors]
        if (existingCluster.status === 'forming') existingCluster.status = 'active'
        await existingCluster.save()
      } else {
        // Calculate P60 price ceiling
        const sorted = group.priceCeilings.sort((a, b) => a - b)
        const p60Index = Math.ceil(sorted.length * 0.6) - 1
        const priceCeiling = sorted[Math.max(0, p60Index)] || 200

        await DemandCluster.create({
          categoryPath: group.categoryPath,
          city: group.city,
          area: group.area || undefined,
          signalCount: totalSignals,
          priceCeiling,
          status: 'active',
          isFlashCell: false,
          contributorIds: [...group.contributors],
          expiryAt: new Date(Date.now() + 72 * 60 * 60 * 1000), // 72h TTL
        })
        clustersFormed++

        // PULSE 3.0 — Socket.io real-time cluster formation event
        try {
          const socketUrl = process.env.NEXT_PUBLIC_SOCKET_SERVER
          if (socketUrl) {
            await fetch(`${socketUrl}/notify`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                event: 'pulse:cluster:formed',
                room: 'role:user',
                data: {
                  categoryPath: group.categoryPath,
                  city: group.city,
                  area: group.area,
                  signals: totalSignals,
                  priceCeiling,
                  formedAt: new Date().toISOString(),
                },
              }),
            }).catch(() => {})
          }
        } catch { /* non-critical */ }
      }
    }

    // ─── Original notification flow ───
    for (const demand of highDemandRequests) {
      const allStores = await User.find({
        role: 'admin',
        'sellerStatus.isSuspended': { $ne: true },
      })
        .select('_id name email storeProfile addresses')
        .limit(50)
        .lean()

      const matchingStores = allStores.filter((store) =>
        matchesDemandToStore(
          {
            city: demand.city,
            area: demand.area,
          },
          store,
        ),
      )

      for (const store of matchingStores) {
        try {
          await DemandNotification.create({
            demandRequest: demand._id,
            store: store._id,
            notificationType: 'threshold_reached',
            channel: 'dashboard',
            sentAt: new Date(),
          })

          const locationLabel = demand.area?.trim() ? `${demand.area}, ${demand.city}` : demand.city

          await notify({
            userId: store._id.toString(),
            type: 'demand_signal',
            title: 'High Demand Alert',
            message: `"${demand.productName}" is trending in ${locationLabel}. This signal only reached stores serving that zone.`,
            href: '/admin/demand-feed',
          })

          notificationsSent++
        } catch {
          // duplicate or notification failure - skip quietly
        }
      }
    }

    return NextResponse.json({
      message: 'Demand threshold check completed.',
      highDemandRequests: highDemandRequests.length,
      notificationsSent,
      clustersFormed,
      threshold,
      clusterThreshold,
      runAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[cron/demand-threshold] error:', error)
    return NextResponse.json(
      { message: `Error running demand threshold check: ${error}` },
      { status: 500 },
    )
  }
}

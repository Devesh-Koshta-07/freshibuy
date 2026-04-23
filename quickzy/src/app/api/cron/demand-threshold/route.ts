import { NextRequest, NextResponse } from 'next/server'

import connectDB from '@/lib/db'
import { notify } from '@/lib/notifier'
import DemandNotification from '@/models/demandNotification.model'
import DemandRequest from '@/models/demandRequest.model'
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
      .select('_id productName category city area upvoteCount')
      .lean()

    let notificationsSent = 0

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
      threshold,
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

import connectDB from '@/lib/db'
import CommercePool from '@/models/commercePool.model'
import SiteSetting from '@/models/siteSetting.model'
import { getCurrentQuarter } from '@/lib/dgpRewards'

/**
 * Accumulates GMV into the neighbourhood Commerce Pool.
 * Called after order delivery confirmation.
 *
 * Default pool rate: 2% of order GMV (configurable via pulse.pool_rate).
 * Admin reserve: 5% of pool contribution (configurable via pulse.pool_admin_reserve_pct).
 */
export async function accumulateCommercePool(opts: {
  city: string
  area?: string
  orderTotal: number
}) {
  await connectDB()
  const { city, area, orderTotal } = opts
  if (!city || !orderTotal || orderTotal <= 0) return { contributed: 0 }

  const rateSetting = (await SiteSetting.findOne({ key: 'pulse.pool_rate' }).lean()) as
    | { value?: string }
    | null
  const poolRate = Number(rateSetting?.value) || 0.02

  const reserveSetting = (await SiteSetting.findOne({ key: 'pulse.pool_admin_reserve_pct' }).lean()) as
    | { value?: string }
    | null
  const reservePct = Number(reserveSetting?.value) || 0.05

  const contribution = Math.round(orderTotal * poolRate * 100) / 100
  const reserve = Math.round(contribution * reservePct * 100) / 100
  const quarter = getCurrentQuarter()

  await CommercePool.findOneAndUpdate(
    { city: city.toLowerCase(), area: (area || '').toLowerCase() || undefined, quarter },
    {
      $inc: {
        totalGmv: orderTotal,
        poolAmount: contribution,
        adminReserve: reserve,
      },
      $setOnInsert: { status: 'accumulating' },
    },
    { upsert: true },
  )

  return { contributed: contribution }
}

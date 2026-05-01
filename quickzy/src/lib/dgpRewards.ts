import connectDB from '@/lib/db'
import DgpWallet from '@/models/dgpWallet.model'
import SiteSetting from '@/models/siteSetting.model'

type DgpAwardOpts = {
  userId: string
  categoryPath: string // e.g. 'grocery/oils'
  action: 'request' | 'upvote' | 'browse' | 'fulfillment_bonus' | 'purchase'
}

/**
 * DGP amounts are stored in SiteSettings so superadmin can tune them:
 * Key: 'pulse.dgp_request'  -> '40'
 * Key: 'pulse.dgp_upvote'   -> '8'
 * Key: 'pulse.dgp_browse'   -> '2'
 * Key: 'pulse.dgp_fulfillment_bonus' -> '25'
 * Key: 'pulse.dgp_purchase' -> '10'
 */
export async function awardDGP({ userId, categoryPath, action }: DgpAwardOpts) {
  await connectDB()

  const key = `pulse.dgp_${action}`
  const setting = (await SiteSetting.findOne({ key }).lean()) as { value?: string } | null
  const amount = Number(setting?.value) || 0
  if (!amount) return { awarded: 0 }

  const quarter = getCurrentQuarter()
  await DgpWallet.findOneAndUpdate(
    { user: userId, categoryPath, quarter },
    {
      $setOnInsert: { user: userId, categoryPath, quarter },
      $inc: { balance: amount, lifetimeBalance: amount },
      $set: { updatedAt: new Date() },
    },
    { upsert: true },
  )
  return { awarded: amount }
}

export function getCurrentQuarter() {
  const d = new Date()
  const q = Math.ceil((d.getMonth() + 1) / 3)
  return `${d.getFullYear()}-Q${q}`
}

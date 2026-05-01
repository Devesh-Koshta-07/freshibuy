import { NextRequest, NextResponse } from 'next/server'
import connectDB from '@/lib/db'
import DgpWallet from '@/models/dgpWallet.model'
import SiteSetting from '@/models/siteSetting.model'
import { getCurrentQuarter } from '@/lib/dgpRewards'

/**
 * GET /api/cron/dgp-decay
 *
 * Quarterly DGP decay cron — runs at the start of each new quarter.
 * Policy options (set via SiteSetting 'pulse.dgp_decay_policy'):
 *   - 'reset'    → zero out all balances from previous quarters
 *   - 'rollover' → carry 50% of balance into the new quarter (default)
 *   - 'freeze'   → do nothing, old quarters remain as-is
 *
 * Only processes wallets from the *previous* quarter.
 */
export async function GET(request: NextRequest) {
  try {
    const cronSecret = request.headers.get('x-cron-secret')
    if (cronSecret !== process.env.CRON_SECRET && process.env.NODE_ENV === 'production') {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    await connectDB()

    const currentQuarter = getCurrentQuarter()

    // Determine the previous quarter
    const [yearStr, qStr] = currentQuarter.split('-Q')
    const year = Number(yearStr)
    const q = Number(qStr)
    const prevQ = q === 1 ? 4 : q - 1
    const prevYear = q === 1 ? year - 1 : year
    const previousQuarter = `${prevYear}-Q${prevQ}`

    // Get decay policy
    const policySetting = (await SiteSetting.findOne({ key: 'pulse.dgp_decay_policy' }).lean()) as
      | { value?: string }
      | null
    const policy = policySetting?.value || 'rollover'

    if (policy === 'freeze') {
      return NextResponse.json({
        message: 'DGP decay skipped — policy is freeze',
        policy,
        previousQuarter,
      })
    }

    // Find all wallets from previous quarter with remaining balance
    const prevWallets = await DgpWallet.find({
      quarter: previousQuarter,
      balance: { $gt: 0 },
    })

    let processed = 0
    let rolledOver = 0

    for (const wallet of prevWallets) {
      if (policy === 'reset') {
        // Zero out previous quarter balance
        wallet.balance = 0
        await wallet.save()
        processed++
      } else if (policy === 'rollover') {
        // Carry 50% into current quarter
        const rolloverAmount = Math.floor(wallet.balance * 0.5)

        if (rolloverAmount > 0) {
          await DgpWallet.findOneAndUpdate(
            {
              user: wallet.user,
              categoryPath: wallet.categoryPath,
              quarter: currentQuarter,
            },
            {
              $setOnInsert: {
                user: wallet.user,
                categoryPath: wallet.categoryPath,
                quarter: currentQuarter,
              },
              $inc: { balance: rolloverAmount },
              $set: { updatedAt: new Date() },
            },
            { upsert: true },
          )
          rolledOver++
        }

        // Zero out old quarter
        wallet.balance = 0
        await wallet.save()
        processed++
      }
    }

    return NextResponse.json({
      message: `DGP decay completed for ${previousQuarter}`,
      policy,
      previousQuarter,
      currentQuarter,
      processed,
      rolledOver,
      runAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[cron/dgp-decay] Error:', error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}

import mongoose from 'mongoose'

import CreditWallet from '@/models/creditWallet.model'
import User from '@/models/user.model'

type AwardOptions = {
  userId: mongoose.Types.ObjectId | string
  amount: number
  reason: string
  orderId?: mongoose.Types.ObjectId | string
}

export async function awardPlatformCredits({
  userId,
  amount,
  reason,
  orderId,
}: AwardOptions) {
  const normalizedAmount = Math.max(0, Math.round(Number(amount) || 0))
  if (!normalizedAmount) return { creditedAmount: 0, multiplier: 1, expiresAt: null as Date | null }

  const user = await User.findById(userId).select('proSubscription').lean()
  const proActive =
    Boolean(user?.proSubscription?.active) &&
    Boolean(user?.proSubscription?.endDate) &&
    new Date(user?.proSubscription?.endDate as string | number | Date).getTime() > Date.now()

  const multiplier = proActive ? Math.max(2, Number(user?.proSubscription?.creditMultiplier ?? 2)) : 1
  const creditedAmount = normalizedAmount * multiplier
  const expiresAt = proActive ? null : new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)

  await CreditWallet.findOneAndUpdate(
    { user: userId },
    {
      $setOnInsert: { user: userId },
      $inc: { balance: creditedAmount },
      $push: {
        transactions: {
          type: 'credit',
          amount: creditedAmount,
          reason: reason.slice(0, 200),
          orderId,
          createdAt: new Date(),
          expiresAt,
        },
      },
    },
    { upsert: true },
  )

  return { creditedAmount, multiplier, expiresAt }
}

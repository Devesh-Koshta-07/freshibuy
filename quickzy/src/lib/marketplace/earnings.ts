import mongoose from 'mongoose'

import connectDB from '@/lib/db'
import Order from '@/models/order.model'
import SellerEarning from '@/models/sellerEarning.model'

import { getPlatformCommissionPercent } from './settings'

const parseMoney = (value: unknown) => {
  if (typeof value !== 'string') return 0
  const normalized = value.replace(/[^\d.-]/g, '').trim()
  const numeric = Number(normalized)
  if (!Number.isFinite(numeric)) return 0
  return Math.max(0, numeric)
}

export function calculateRevenueSplit({
  itemTotal,
  storeCommissionPercent,
  platformCommissionPercent,
}: {
  itemTotal: number
  storeCommissionPercent: number
  platformCommissionPercent: number
}) {
  const total = Number.isFinite(itemTotal) ? Math.max(0, itemTotal) : 0
  const storePercent = Number.isFinite(storeCommissionPercent) ? Math.min(90, Math.max(0, storeCommissionPercent)) : 0
  const platformPercent = Number.isFinite(platformCommissionPercent)
    ? Math.min(30, Math.max(0, platformCommissionPercent))
    : 0

  const storeShare = Math.round(total * (storePercent / 100))
  const platformFee = Math.round(total * (platformPercent / 100))
  const sellerShare = Math.max(0, Math.round(total - storeShare - platformFee))

  return { storeShare, platformFee, sellerShare }
}

type LeanOrder = {
  _id: mongoose.Types.ObjectId
  store?: mongoose.Types.ObjectId
  items?: Array<{
    grocery?: mongoose.Types.ObjectId
    price?: string
    quantity?: number
    seller?: mongoose.Types.ObjectId
    storeCommissionPercent?: number
    platformCommissionPercent?: number
    fulfillmentMethod?: string
    sellerRequest?: mongoose.Types.ObjectId
  }>
}

async function createSellerEarningsForOrderDocs(orders: LeanOrder[]) {
  if (!orders.length) return { created: 0 }

  const defaultPlatformPercent = await getPlatformCommissionPercent()

  let created = 0
  for (const order of orders) {
    const orderId = order?._id
    const storeId = order?.store
    if (!orderId || !storeId) continue

    for (const item of order.items ?? []) {
      const sellerId = item?.seller
      const groceryId = item?.grocery
      if (!sellerId || !groceryId) continue

      const quantity = typeof item.quantity === 'number' && Number.isFinite(item.quantity) ? Math.max(1, Math.floor(item.quantity)) : 1
      const price = parseMoney(item.price)
      const itemTotal = Math.round(price * quantity)

      const storeCommissionPercent =
        typeof item.storeCommissionPercent === 'number' && Number.isFinite(item.storeCommissionPercent)
          ? item.storeCommissionPercent
          : 0

      const platformCommissionPercent =
        typeof item.platformCommissionPercent === 'number' && Number.isFinite(item.platformCommissionPercent)
          ? item.platformCommissionPercent
          : defaultPlatformPercent

      const split = calculateRevenueSplit({ itemTotal, storeCommissionPercent, platformCommissionPercent })

      try {
        const result = await SellerEarning.updateOne(
          { order: orderId, grocery: groceryId },
          {
            $setOnInsert: {
              seller: sellerId,
              store: storeId,
              order: orderId,
              grocery: groceryId,
              sellerRequest: item.sellerRequest,
              quantity,
              itemTotal,
              sellerShare: split.sellerShare,
              storeShare: split.storeShare,
              platformFee: split.platformFee,
              currency: 'INR',
              payoutStatus: 'pending',
            },
          },
          { upsert: true },
        )

        if (result.upsertedCount) created += 1
      } catch {
        // ignore idempotency / duplicate errors
      }
    }
  }

  return { created }
}

export async function createSellerEarningsForGroup(groupId: string) {
  if (!groupId || !mongoose.Types.ObjectId.isValid(groupId)) {
    return { created: 0 }
  }

  await connectDB()
  const orders = (await Order.find({ groupId: new mongoose.Types.ObjectId(groupId), isPaid: true })
    .select('store items')
    .lean()) as LeanOrder[]

  return createSellerEarningsForOrderDocs(orders)
}

export async function createSellerEarningsForOrderIds(orderIds: string[]) {
  const ids = (orderIds ?? []).filter((x) => mongoose.Types.ObjectId.isValid(x)).map((x) => new mongoose.Types.ObjectId(x))
  if (!ids.length) return { created: 0 }

  await connectDB()
  const orders = (await Order.find({ _id: { $in: ids }, isPaid: true }).select('store items').lean()) as LeanOrder[]

  return createSellerEarningsForOrderDocs(orders)
}


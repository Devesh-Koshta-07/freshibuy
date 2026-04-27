import connectDB from '@/lib/db'
import Grocery from '@/models/grocery.model'
import Order from '@/models/order.model'
import { getLiveUserPresence, resolveLiveOnlineFlag } from '@/lib/socketPresence'

export type UserOrderStatus = 'pending' | 'preparing' | 'packed' | 'out for delivery' | 'delivered' | 'cancelled'

export type PlainUserOrderItem = {
  groceryId?: string
  name?: string
  price?: string
  unit?: string
  image?: string
  quantity?: number
  category?: string
}

export type PlainUserOrder = {
  _id: string
  createdAtLabel: string
  expectedDeliveryLabel: string
  paymentMethod?: 'cod' | 'online'
  isPaid?: boolean
  status?: UserOrderStatus
  totalAmount?: number
  items: PlainUserOrderItem[]
  address?: {
    fullAddress?: string
    city?: string
    state?: string
    pincode?: string
  }
  assignedDeliveryBoy?: {
    _id?: string
    name?: string
    mobile?: string
    image?: string
    isOnline?: boolean
  }
  deliveryRating?: {
    score?: number
    review?: string
  }
}

type LeanOrder = {
  _id: unknown
  createdAt?: Date
  items?: Array<{
    grocery?: unknown
    name?: string
    price?: string
    unit?: string
    image?: string
    quantity?: number
  }>
  paymentMethod?: 'cod' | 'online'
  isPaid?: boolean
  status?: UserOrderStatus
  totalAmount?: number
  address?: PlainUserOrder['address']
  assignedDeliveryBoy?: {
    _id?: unknown
    name?: string
    mobile?: string
    image?: string
    isOnline?: boolean
  } | null
  deliveryRating?: {
    score?: number
    review?: string
  }
}

type LeanGrocery = { _id: unknown; category?: string }

const formatDateTimeUTC = (value?: Date) => {
  if (!value) return '\u2014'

  const date = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(value)

  const time = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  }).format(value)

  return `${date} \u00B7 ${time}`
}

export async function getUserOrdersView(userId: string): Promise<PlainUserOrder[]> {
  await connectDB()

  const orders = (await Order.find({ user: userId })
    .sort({ createdAt: -1 })
    .populate('assignedDeliveryBoy', 'name mobile image isOnline')
    .lean()) as LeanOrder[]

  const groceryIdSet = new Set<string>()
  for (const order of orders) {
    for (const item of order.items ?? []) {
      if (!item?.grocery) continue
      groceryIdSet.add(String(item.grocery))
    }
  }

  const groceryIds = Array.from(groceryIdSet)
  const groceryDocs = groceryIds.length
    ? ((await Grocery.find({ _id: { $in: groceryIds } }).select('category').lean()) as LeanGrocery[])
    : []
  const assignedDeliveryBoyIds = Array.from(
    new Set(
      orders
        .map((order) => (order.assignedDeliveryBoy?._id ? String(order.assignedDeliveryBoy._id) : null))
        .filter((value): value is string => Boolean(value)),
    ),
  )
  const presenceMap = await getLiveUserPresence(assignedDeliveryBoyIds)

  const categoryById = new Map<string, string>()
  for (const doc of groceryDocs) {
    const id = doc?._id ? String(doc._id) : null
    if (!id) continue
    const category = typeof doc.category === 'string' && doc.category.trim() ? doc.category : 'Groceries'
    categoryById.set(id, category)
  }

  return orders.map((order) => {
    const createdAt = order.createdAt
    const expected = createdAt ? new Date(createdAt.getTime() + 45 * 60 * 1000) : undefined

    return {
      _id: String(order._id),
      createdAtLabel: formatDateTimeUTC(createdAt),
      expectedDeliveryLabel: formatDateTimeUTC(expected),
      paymentMethod: order.paymentMethod,
      isPaid: Boolean(order.isPaid),
      status: order.status,
      totalAmount: typeof order.totalAmount === 'number' ? order.totalAmount : undefined,
      items: (order.items ?? []).map((item) => {
        const groceryId = item?.grocery ? String(item.grocery) : undefined
        return {
          groceryId,
          name: item?.name,
          price: item?.price,
          unit: item?.unit,
          image: item?.image,
          quantity: item?.quantity,
          category: groceryId ? categoryById.get(groceryId) : undefined,
        }
      }),
      address: order.address,
      assignedDeliveryBoy: order.assignedDeliveryBoy
        ? {
            _id: order.assignedDeliveryBoy._id ? String(order.assignedDeliveryBoy._id) : undefined,
            name: order.assignedDeliveryBoy.name,
            mobile: order.assignedDeliveryBoy.mobile,
            image: order.assignedDeliveryBoy.image,
            isOnline: resolveLiveOnlineFlag(
              order.assignedDeliveryBoy._id ? String(order.assignedDeliveryBoy._id) : undefined,
              order.assignedDeliveryBoy.isOnline,
              presenceMap,
            ),
          }
        : undefined,
      deliveryRating: order.deliveryRating?.score
        ? { score: order.deliveryRating.score, review: order.deliveryRating.review }
        : undefined,
    }
  })
}

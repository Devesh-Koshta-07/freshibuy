import connectDB from '@/lib/db'
import Grocery from '@/models/grocery.model'
import Order from '@/models/order.model'
import { getLiveUserPresence, resolveLiveOnlineFlag } from '@/lib/socketPresence'

export type OrderStatus = 'pending' | 'preparing' | 'packed' | 'out for delivery' | 'delivered' | 'cancelled'

export type PlainOrderItem = {
  groceryId?: string
  name?: string
  price?: string
  unit?: string
  image?: string
  quantity?: number
  category?: string
}

export type PlainAssignedDeliveryBoy = {
  _id?: string
  name?: string
  mobile?: string
  image?: string
  isOnline?: boolean
}

export type PlainOrder = {
  _id: string
  orderNumber: string
  createdAtLabel: string
  createdAtMs: number
  assignmentId?: string | null
  paymentMethod?: 'cod' | 'online'
  isPaid?: boolean
  status?: OrderStatus
  totalAmount?: number
  customer?: {
    _id?: string
    name?: string
    email?: string
    mobile?: string
    image?: string
  }
  assignedDeliveryBoy?: PlainAssignedDeliveryBoy | null
  address?: {
    fullName?: string
    mobile?: string
    city?: string
    state?: string
    pincode?: string
    fullAddress?: string
  }
  items: PlainOrderItem[]
}

type LeanOrder = {
  _id: unknown
  createdAt?: Date
  assignment?: unknown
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
  status?: OrderStatus
  totalAmount?: number
  address?: PlainOrder['address']
  user?: Record<string, unknown> | null
  assignedDeliveryBoy?: Record<string, unknown> | null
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

const orderNumberFromId = (id: string) => {
  const tail = id.slice(-6)
  const numeric = Number.parseInt(tail, 16)
  const stable = Number.isFinite(numeric) ? numeric % 100000 : 0
  return `#QZ${String(stable).padStart(5, '0')}`
}

export async function getManageOrdersView(storeId: string): Promise<PlainOrder[]> {
  const orders = (await Order.find({ store: storeId })
    .sort({ createdAt: -1 })
    .select(
      'createdAt assignment items paymentMethod isPaid status totalAmount address user assignedDeliveryBoy',
    )
    .populate('user', 'name email mobile image')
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
        .map((order) => {
          const assignedDoc =
            order.assignedDeliveryBoy && typeof order.assignedDeliveryBoy === 'object' ? order.assignedDeliveryBoy : null
          return assignedDoc?._id ? String(assignedDoc._id) : null
        })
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
    const id = String(order._id)
    const createdAtMs = createdAt ? createdAt.getTime() : 0
    const customerDoc = order.user && typeof order.user === 'object' ? order.user : null
    const assignedDoc =
      order.assignedDeliveryBoy && typeof order.assignedDeliveryBoy === 'object' ? order.assignedDeliveryBoy : null

    return {
      _id: id,
      orderNumber: orderNumberFromId(id),
      createdAtLabel: formatDateTimeUTC(createdAt),
      createdAtMs,
      assignmentId: order.assignment ? String(order.assignment) : null,
      paymentMethod: order.paymentMethod,
      isPaid: Boolean(order.isPaid),
      status: order.status,
      totalAmount: typeof order.totalAmount === 'number' ? order.totalAmount : undefined,
      customer: customerDoc
        ? {
            _id: customerDoc._id ? String(customerDoc._id) : undefined,
            name: typeof customerDoc.name === 'string' ? customerDoc.name : undefined,
            email: typeof customerDoc.email === 'string' ? customerDoc.email : undefined,
            mobile: typeof customerDoc.mobile === 'string' ? customerDoc.mobile : undefined,
            image: typeof customerDoc.image === 'string' ? customerDoc.image : undefined,
          }
        : undefined,
      assignedDeliveryBoy: assignedDoc
        ? {
            _id: assignedDoc._id ? String(assignedDoc._id) : undefined,
            name: typeof assignedDoc.name === 'string' ? assignedDoc.name : undefined,
            mobile: typeof assignedDoc.mobile === 'string' ? assignedDoc.mobile : undefined,
            image: typeof assignedDoc.image === 'string' ? assignedDoc.image : undefined,
            isOnline: resolveLiveOnlineFlag(
              assignedDoc._id ? String(assignedDoc._id) : undefined,
              assignedDoc.isOnline,
              presenceMap,
            ),
          }
        : null,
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
    }
  })
}

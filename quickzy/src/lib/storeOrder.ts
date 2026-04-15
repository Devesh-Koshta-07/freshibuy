import mongoose from 'mongoose'

import Grocery from '@/models/grocery.model'

const FREE_DELIVERY_THRESHOLD = 600
const DELIVERY_FEE = 40

export class OrderValidationError extends Error {
  status: number

  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export type ResolvedOrderItem = {
  grocery: mongoose.Types.ObjectId
  name: string
  price: string
  unit: string
  image: string
  quantity: number
  seller?: mongoose.Types.ObjectId
  storeCommissionPercent?: number
  fulfillmentMethod?: 'store_fulfilled' | 'seller_pickup'
  sellerRequest?: mongoose.Types.ObjectId
}

type GroceryLean = {
  _id: mongoose.Types.ObjectId
  name: string
  price: string
  unit: string
  image: string
  store?: mongoose.Types.ObjectId
  seller?: mongoose.Types.ObjectId
  sellerRequest?: mongoose.Types.ObjectId
  commissionRate?: number
  fulfillmentMethod?: 'store_fulfilled' | 'seller_pickup'
  stock?: number
  discountPercent?: number
  isActive?: boolean
}

const parseMoney = (value: unknown) => {
  if (typeof value !== 'string') return 0
  const normalized = value.replace(/[^\d.-]/g, '').trim()
  const numeric = Number(normalized)
  return Number.isFinite(numeric) ? numeric : 0
}

const toObjectId = (value: unknown, label: string) => {
  if (typeof value !== 'string' || !mongoose.Types.ObjectId.isValid(value)) {
    throw new OrderValidationError(`Invalid ${label}`)
  }
  return new mongoose.Types.ObjectId(value)
}

export async function resolveSingleStoreOrderPayload(items: unknown) {
  const payload = await resolveMultiStoreOrderPayload(items)
  if (payload.orders.length !== 1) {
    throw new OrderValidationError('Your cart contains items from multiple stores. Please place separate orders per store.')
  }

  const only = payload.orders[0]
  return { store: only.store, items: only.items, totalAmount: only.totalAmount }
}

export type ResolvedStoreOrder = {
  store: mongoose.Types.ObjectId
  items: ResolvedOrderItem[]
  subtotal: number
  deliveryFee: number
  totalAmount: number
}

const clampDiscount = (value: unknown) => {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return 0
  return Math.min(90, Math.max(0, numeric))
}

const effectiveUnitPrice = (basePrice: string, discountPercent: unknown) => {
  const base = parseMoney(basePrice)
  if (!Number.isFinite(base) || base <= 0) return basePrice
  const discount = clampDiscount(discountPercent)
  if (!discount) return basePrice
  const discounted = Math.round(base * (1 - discount / 100))
  return String(Math.max(0, discounted))
}

export async function resolveMultiStoreOrderPayload(items: unknown) {
  if (!Array.isArray(items) || !items.length) {
    throw new OrderValidationError('Order items are required')
  }

  const requested = items.map((item) => {
    const entry = item && typeof item === 'object' ? (item as Record<string, unknown>) : null
    const groceryId = toObjectId(entry?.grocery, 'grocery id')
    const quantityRaw = entry?.quantity
    const quantityNumber = typeof quantityRaw === 'number' ? quantityRaw : Number(quantityRaw)
    const quantity = Number.isFinite(quantityNumber) ? Math.floor(quantityNumber) : 0

    if (quantity <= 0) {
      throw new OrderValidationError('Invalid quantity')
    }

    return { groceryId, quantity }
  })

  const uniqueIds = Array.from(new Set(requested.map((x) => String(x.groceryId))))
  const groceries = (await Grocery.find({ _id: { $in: uniqueIds }, isActive: true })
    .select('name price unit image store stock discountPercent isActive seller sellerRequest commissionRate fulfillmentMethod')
    .lean()) as GroceryLean[]

  const groceryById = new Map(groceries.map((doc) => [String(doc._id), doc]))

  const ordersByStore = new Map<
    string,
    { store: mongoose.Types.ObjectId; items: ResolvedOrderItem[]; subtotal: number }
  >()

  for (const { groceryId, quantity } of requested) {
    const doc = groceryById.get(String(groceryId))
    if (!doc) {
      throw new OrderValidationError('One or more items are unavailable', 404)
    }

    const store = doc.store ? String(doc.store) : null
    if (!store || !mongoose.Types.ObjectId.isValid(store)) {
      throw new OrderValidationError('One or more items are not assigned to a store', 400)
    }

    const stock = typeof doc.stock === 'number' && Number.isFinite(doc.stock) ? doc.stock : 0
    if (stock < quantity) {
      const name = typeof doc.name === 'string' && doc.name.trim() ? doc.name : 'this item'
      throw new OrderValidationError(`Insufficient stock for ${name}`)
    }

    const price = effectiveUnitPrice(doc.price, doc.discountPercent)
    const resolved: ResolvedOrderItem = {
      grocery: doc._id,
      name: doc.name,
      price,
      unit: doc.unit,
      image: doc.image,
      quantity,
      seller: doc.seller,
      storeCommissionPercent: typeof doc.commissionRate === 'number' && Number.isFinite(doc.commissionRate) ? doc.commissionRate : 0,
      fulfillmentMethod: doc.fulfillmentMethod,
      sellerRequest: doc.sellerRequest,
    }

    const existing = ordersByStore.get(store)
    const lineTotal = parseMoney(price) * quantity

    if (existing) {
      existing.items.push(resolved)
      existing.subtotal += lineTotal
      continue
    }

    ordersByStore.set(store, {
      store: new mongoose.Types.ObjectId(store),
      items: [resolved],
      subtotal: lineTotal,
    })
  }

  const orders: ResolvedStoreOrder[] = Array.from(ordersByStore.values()).map((entry) => {
    const deliveryFee = entry.subtotal > 0 && entry.subtotal < FREE_DELIVERY_THRESHOLD ? DELIVERY_FEE : 0
    const totalAmount = Math.max(0, entry.subtotal + deliveryFee)
    return { store: entry.store, items: entry.items, subtotal: entry.subtotal, deliveryFee, totalAmount }
  })

  const grandTotal = orders.reduce((sum, order) => sum + order.totalAmount, 0)

  return { orders, grandTotal }
}

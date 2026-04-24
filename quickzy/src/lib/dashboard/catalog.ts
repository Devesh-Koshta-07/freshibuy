import { unstable_cache } from 'next/cache'

import connectDB from '@/lib/db'
import Grocery from '@/models/grocery.model'
import Order from '@/models/order.model'
import User from '@/models/user.model'

export type DashboardCatalogItem = {
  _id: string
  name: string
  category: string
  price: string
  unit: string
  image: string
  storeId?: string
  storeName?: string
  storeLogo?: string
  isIndependentSeller?: boolean
  stock?: number
  discountPercent?: number
  rating?: number
  reviewCount?: number
  createdAt?: string
  updatedAt?: string
}

type GroceryDoc = {
  _id: unknown
  name: string
  category: string
  price: string
  unit: string
  image: string
  store?: unknown
  seller?: unknown
  stock?: number
  discountPercent?: number
  rating?: number
  reviewCount?: number
  createdAt?: Date
  updatedAt?: Date
}

type StoreInfo = {
  name: string
  logo?: string
}

const SHELF_SIZE = 12
const GROCERY_SELECT =
  'name category price unit image store seller stock discountPercent rating reviewCount createdAt updatedAt'

const toPlain = (doc: GroceryDoc, storeById: Map<string, StoreInfo>): DashboardCatalogItem => {
  const storeId = doc.store ? String(doc.store) : undefined
  const store = storeId ? storeById.get(storeId) : undefined

  return {
    _id: String(doc._id),
    name: doc.name,
    category: doc.category,
    price: doc.price,
    unit: doc.unit,
    image: doc.image,
    storeId,
    storeName: store?.name,
    storeLogo: store?.logo,
    isIndependentSeller: Boolean(doc.seller),
    stock: typeof doc.stock === 'number' && Number.isFinite(doc.stock) ? doc.stock : 0,
    discountPercent:
      typeof doc.discountPercent === 'number' && Number.isFinite(doc.discountPercent) ? doc.discountPercent : 0,
    rating: typeof doc.rating === 'number' && Number.isFinite(doc.rating) ? doc.rating : 0,
    reviewCount: typeof doc.reviewCount === 'number' && Number.isFinite(doc.reviewCount) ? doc.reviewCount : 0,
    createdAt: doc.createdAt ? doc.createdAt.toISOString() : undefined,
    updatedAt: doc.updatedAt ? doc.updatedAt.toISOString() : undefined,
  }
}

const loadPublicCatalogItems = async (): Promise<DashboardCatalogItem[]> => {
  await connectDB()

  const docs = (await Grocery.find({
    store: { $exists: true },
    $or: [{ isActive: true }, { isActive: { $exists: false } }],
  })
    .sort({ _id: -1 })
    .select(GROCERY_SELECT)
    .lean()) as GroceryDoc[]

  if (!docs.length) {
    return []
  }

  const storeIds = Array.from(new Set(docs.map((doc) => (doc.store ? String(doc.store) : '')).filter(Boolean)))
  const storeDocs = storeIds.length
    ? ((await User.find({ _id: { $in: storeIds } })
        .select('name image storeProfile')
        .lean()) as unknown as Array<Record<string, unknown>>)
    : []

  const storeById = new Map<string, StoreInfo>()
  for (const store of storeDocs) {
    const id = store._id ? String(store._id) : ''
    if (!id) continue

    const profile = (store.storeProfile ?? {}) as Record<string, unknown>
    const fallbackName = typeof store.name === 'string' && store.name.trim() ? store.name : 'Store'
    const fallbackLogo = typeof store.image === 'string' ? store.image : undefined

    storeById.set(id, {
      name: typeof profile.name === 'string' && profile.name.trim() ? profile.name : fallbackName,
      logo: typeof profile.logo === 'string' && profile.logo.trim() ? profile.logo : fallbackLogo,
    })
  }

  return docs.map((doc) => toPlain(doc, storeById))
}

const loadPublicBestSellerItems = async (): Promise<DashboardCatalogItem[]> => {
  await connectDB()

  const [items, bestSellerRows] = await Promise.all([
    getPublicCatalogItems(),
    Order.aggregate([
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.grocery',
          quantity: { $sum: { $ifNull: ['$items.quantity', 1] } },
        },
      },
      { $sort: { quantity: -1 } },
      { $limit: SHELF_SIZE },
    ]) as Promise<Array<{ _id: unknown }>>,
  ])

  if (!items.length) {
    return []
  }

  const itemById = new Map(items.map((item) => [item._id, item]))
  const ranked = bestSellerRows
    .map((row) => (row._id ? itemById.get(String(row._id)) : undefined))
    .filter(Boolean) as DashboardCatalogItem[]

  return ranked.length ? ranked : items.slice(0, SHELF_SIZE)
}

const getCachedPublicCatalogItems = unstable_cache(loadPublicCatalogItems, ['freshiby-public-catalog-items-v1'], {
  revalidate: 60,
})

const getCachedPublicBestSellerItems = unstable_cache(
  loadPublicBestSellerItems,
  ['freshiby-public-best-sellers-v1'],
  {
    revalidate: 60,
  },
)

export const getPublicCatalogItems = async () => getCachedPublicCatalogItems()

export const getPublicDashboardData = async () => {
  const [items, bestSellers] = await Promise.all([getPublicCatalogItems(), getCachedPublicBestSellerItems()])
  return { items, bestSellers }
}

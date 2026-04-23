import { NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { isPlatformAdmin } from '@/lib/marketplace/permissions'
import { isAdminOrAbove } from '@/lib/rbac'
import Grocery from '@/models/grocery.model'
import Order from '@/models/order.model'
import SellerRequest from '@/models/sellerRequest.model'
import User from '@/models/user.model'

const ACTIVE_ORDER_STATUSES = ['pending', 'preparing', 'packed', 'out for delivery']
const LOW_STOCK_THRESHOLD = 5

export async function GET() {
  try {
    const session = await auth()
    const storeId = session?.user?.id
    const role = session?.user?.role

    if (!storeId) return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    if (!isAdminOrAbove(role)) return NextResponse.json({ message: 'Unauthorized access' }, { status: 403 })

    await connectDB()

    const platformAdmin = isPlatformAdmin(session)

    const [storeDoc, activeOrders, pendingSellerRequests, lowStockItems, inactiveGroceries, moderationQueue] =
      await Promise.all([
        User.findById(storeId).select('name image storeProfile').lean(),
        Order.countDocuments({ store: storeId, status: { $in: ACTIVE_ORDER_STATUSES } }),
        SellerRequest.countDocuments({ store: storeId, status: 'pending' }),
        Grocery.countDocuments({ store: storeId, isActive: true, stock: { $lte: LOW_STOCK_THRESHOLD } }),
        Grocery.countDocuments({ store: storeId, isActive: false }),
        platformAdmin
          ? SellerRequest.countDocuments({ 'moderation.status': { $in: ['flagged', 'blocked'] } })
          : Promise.resolve(0),
      ])

    const user = (storeDoc ?? {}) as Record<string, unknown>
    const profile = (user.storeProfile ?? {}) as Record<string, unknown>
    const fallbackName = typeof user.name === 'string' && user.name.trim() ? user.name : ''
    const fallbackLogo = typeof user.image === 'string' && user.image.trim() ? user.image : ''
    const storeName = typeof profile.name === 'string' && profile.name.trim() ? profile.name : fallbackName
    const storeLogo = typeof profile.logo === 'string' && profile.logo.trim() ? profile.logo : fallbackLogo
    const storeAddress = typeof profile.address === 'string' && profile.address.trim() ? profile.address : ''
    const latitude = typeof profile.latitude === 'number' ? profile.latitude : null
    const longitude = typeof profile.longitude === 'number' ? profile.longitude : null
    const radiusKm = typeof profile.radiusKm === 'number' ? profile.radiusKm : null

    const storeNeedsAttention =
      !storeName || !storeLogo || !storeAddress || latitude === null || longitude === null || radiusKm === null

    return NextResponse.json(
      {
        sections: {
          view: {
            count: lowStockItems + inactiveGroceries,
            lowStockItems,
            inactiveGroceries,
          },
          store: {
            attention: storeNeedsAttention,
          },
          orders: {
            count: activeOrders,
          },
          seller: {
            count: pendingSellerRequests,
          },
          moderation: {
            count: moderationQueue,
            enabled: platformAdmin,
          },
        },
      },
      { status: 200 },
    )
  } catch (error) {
    return NextResponse.json({ message: `sidebar activity error ${error}` }, { status: 500 })
  }
}

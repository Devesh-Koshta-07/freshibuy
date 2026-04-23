import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isAdminOrAbove } from "@/lib/rbac"
import Grocery from "@/models/grocery.model"
import Order from "@/models/order.model"
import ProductListingRequest from "@/models/productListingRequest.model"
import { NextResponse } from "next/server"

/**
 * GET /api/admin/dashboard-stats
 * Aggregate store-specific stats for the admin dashboard.
 */
export async function GET() {
  try {
    await connectDB()
    const session = await auth()
    if (!session?.user?.id || !isAdminOrAbove(session.user.role)) {
      return NextResponse.json({ message: "Admin access required." }, { status: 403 })
    }

    const storeId = session.user.id

    const [totalProducts, pendingOrders, completedOrders, pendingListings] = await Promise.all([
      Grocery.countDocuments({ store: storeId, isActive: true }),
      Order.countDocuments({ store: storeId, status: { $in: ["pending", "preparing", "packed", "out for delivery"] } }),
      Order.countDocuments({ store: storeId, status: "delivered" }),
      ProductListingRequest.countDocuments({ admin: storeId, status: { $in: ["pending", "revision"] } }),
    ])

    // Revenue — sum of totalAmount for delivered, paid orders
    const revAgg = await Order.aggregate([
      { $match: { store: storeId, status: "delivered", isPaid: true } },
      { $group: { _id: null, total: { $sum: "$totalAmount" } } },
    ])
    const totalRevenue = revAgg[0]?.total ?? 0

    return NextResponse.json({
      totalProducts,
      pendingOrders,
      completedOrders,
      pendingListings,
      totalRevenue,
    })
  } catch (error) {
    console.error("[admin/dashboard-stats] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching stats: ${error}` },
      { status: 500 },
    )
  }
}

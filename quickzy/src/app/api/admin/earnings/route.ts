import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import { auth } from '@/auth'
import { syncCodSettlements } from '@/lib/codSettlements'
import connectDB from '@/lib/db'
import { isAdminOrAbove } from '@/lib/rbac'
import CodSettlement from '@/models/codSettlement.model'
import Order from '@/models/order.model'

/**
 * GET /api/admin/earnings
 * 
 * Returns earnings aggregation for the admin dashboard.
 * Period options: today, yesterday, 7days, 30days, lifetime
 * Breaks down revenue by COD vs Online, computes delivery boy COD collections.
 */
export async function GET() {
  try {
    const session = await auth()
    if (!isAdminOrAbove(session?.user?.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const storeId = session?.user?.id
    if (!storeId || !mongoose.Types.ObjectId.isValid(storeId)) {
      return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
    }

    await connectDB()
    await syncCodSettlements()

    const storeObjectId = new mongoose.Types.ObjectId(storeId)

    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const startOfYesterday = new Date(startOfToday)
    startOfYesterday.setDate(startOfYesterday.getDate() - 1)
    const startOf7Days = new Date(startOfToday)
    startOf7Days.setDate(startOf7Days.getDate() - 7)
    const startOf30Days = new Date(startOfToday)
    startOf30Days.setDate(startOf30Days.getDate() - 30)

    // Helper to aggregate earnings for a period
    const aggregateEarnings = async (startDate?: Date, endDate?: Date) => {
      const dateMatch = startDate
        ? {
            effectiveDeliveredAt: {
              $gte: startDate,
              ...(endDate ? { $lt: endDate } : {}),
            },
          }
        : null

      const pipeline = [
        { $match: { status: 'delivered', store: storeObjectId } },
        {
          $addFields: {
            effectiveDeliveredAt: {
              $ifNull: ['$deliveryAt', { $ifNull: ['$updatedAt', '$createdAt'] }],
            },
          },
        },
        ...(dateMatch ? [{ $match: dateMatch }] : []),
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$totalAmount' },
            totalOrders: { $sum: 1 },
            codRevenue: {
              $sum: { $cond: [{ $eq: ['$paymentMethod', 'cod'] }, '$totalAmount', 0] },
            },
            onlineRevenue: {
              $sum: { $cond: [{ $eq: ['$paymentMethod', 'online'] }, '$totalAmount', 0] },
            },
            codOrders: {
              $sum: { $cond: [{ $eq: ['$paymentMethod', 'cod'] }, 1, 0] },
            },
            onlineOrders: {
              $sum: { $cond: [{ $eq: ['$paymentMethod', 'online'] }, 1, 0] },
            },
          },
        },
      ]

      const result = await Order.aggregate(pipeline)
      const data = result[0] || {
        totalRevenue: 0,
        totalOrders: 0,
        codRevenue: 0,
        onlineRevenue: 0,
        codOrders: 0,
        onlineOrders: 0,
      }
      return data
    }

    // Aggregate for each period
    const [today, yesterday, sevenDays, thirtyDays, lifetime] = await Promise.all([
      aggregateEarnings(startOfToday),
      aggregateEarnings(startOfYesterday, startOfToday),
      aggregateEarnings(startOf7Days),
      aggregateEarnings(startOf30Days),
      aggregateEarnings(),
    ])

    // Daily breakdown for last 30 days (for chart)
    const dailyBreakdown = await Order.aggregate([
      {
        $match: {
          status: 'delivered',
          store: storeObjectId,
        },
      },
      {
        $addFields: {
          effectiveDeliveredAt: {
            $ifNull: ['$deliveryAt', { $ifNull: ['$updatedAt', '$createdAt'] }],
          },
        },
      },
      { $match: { effectiveDeliveredAt: { $gte: startOf30Days } } },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$effectiveDeliveredAt' },
          },
          revenue: { $sum: '$totalAmount' },
          orders: { $sum: 1 },
          cod: { $sum: { $cond: [{ $eq: ['$paymentMethod', 'cod'] }, '$totalAmount', 0] } },
          online: { $sum: { $cond: [{ $eq: ['$paymentMethod', 'online'] }, '$totalAmount', 0] } },
        },
      },
      { $sort: { _id: 1 } },
    ])

    // COD cash with delivery boys (not yet settled)
    const codWithDeliveryBoys = await CodSettlement.aggregate([
      {
        $match: {
          status: 'pending',
          store: storeObjectId,
        },
      },
      {
        $group: {
          _id: '$deliveryBoy',
          totalCodCollected: { $sum: '$amount' },
          orderCount: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'deliveryBoy',
        },
      },
      { $unwind: { path: '$deliveryBoy', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          deliveryBoyId: '$_id',
          deliveryBoyName: { $ifNull: ['$deliveryBoy.name', 'Unknown'] },
          deliveryBoyMobile: { $ifNull: ['$deliveryBoy.mobile', ''] },
          totalCodCollected: 1,
          orderCount: 1,
        },
      },
      { $sort: { totalCodCollected: -1 } },
    ])

    return NextResponse.json({
      periods: {
        today,
        yesterday,
        sevenDays,
        thirtyDays,
        lifetime,
      },
      dailyBreakdown: dailyBreakdown.map((d) => ({
        date: d._id,
        revenue: d.revenue,
        orders: d.orders,
        cod: d.cod,
        online: d.online,
      })),
      codWithDeliveryBoys: codWithDeliveryBoys.map((d) => ({
        deliveryBoyId: String(d.deliveryBoyId),
        deliveryBoyName: d.deliveryBoyName,
        deliveryBoyMobile: d.deliveryBoyMobile,
        totalCodCollected: d.totalCodCollected,
        orderCount: d.orderCount,
      })),
    })
  } catch (error) {
    console.error('[Admin Earnings] Error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

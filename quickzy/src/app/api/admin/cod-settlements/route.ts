import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { syncCodSettlements } from '@/lib/codSettlements'
import connectDB from '@/lib/db'
import { isAdminOrAbove } from '@/lib/rbac'
import CodSettlement from '@/models/codSettlement.model'
import mongoose from 'mongoose'

/**
 * GET /api/admin/cod-settlements
 *
 * Returns all pending COD settlements grouped by delivery boy.
 * Also returns recently collected settlements for audit trail.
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

    // Sync: ensure every delivered COD order has a settlement record
    await syncCodSettlements()

    const storeObjectId = new mongoose.Types.ObjectId(storeId)

    // Pending settlements grouped by delivery boy
    const pendingByBoy = await CodSettlement.aggregate([
      { $match: { status: 'pending', store: storeObjectId } },
      {
        $group: {
          _id: '$deliveryBoy',
          totalAmount: { $sum: '$amount' },
          orderCount: { $sum: 1 },
          settlements: {
            $push: {
              _id: '$_id',
              order: '$order',
              amount: '$amount',
              createdAt: '$createdAt',
            },
          },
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
          totalAmount: 1,
          orderCount: 1,
          settlements: 1,
        },
      },
      { $sort: { totalAmount: -1 } },
    ])

    // Recently collected (last 20)
    const recentlyCollected = await CodSettlement.find({ status: 'collected', store: storeObjectId })
      .sort({ collectedAt: -1 })
      .limit(20)
      .populate('deliveryBoy', 'name mobile')
      .populate('collectedBy', 'name')
      .lean()

    const totalPending = pendingByBoy.reduce(
      (sum: number, boy: { totalAmount: number }) => sum + boy.totalAmount,
      0,
    )

    return NextResponse.json({
      totalPending,
      pendingByBoy: pendingByBoy.map(
        (boy: {
          deliveryBoyId: mongoose.Types.ObjectId
          deliveryBoyName: string
          deliveryBoyMobile: string
          totalAmount: number
          orderCount: number
          settlements: Array<{
            _id: mongoose.Types.ObjectId
            order: mongoose.Types.ObjectId
            amount: number
            createdAt: Date
          }>
        }) => ({
          deliveryBoyId: String(boy.deliveryBoyId),
          deliveryBoyName: boy.deliveryBoyName,
          deliveryBoyMobile: boy.deliveryBoyMobile,
          totalAmount: boy.totalAmount,
          orderCount: boy.orderCount,
          settlements: boy.settlements.map(
            (s: {
              _id: mongoose.Types.ObjectId
              order: mongoose.Types.ObjectId
              amount: number
              createdAt: Date
            }) => ({
              _id: String(s._id),
              orderId: String(s.order),
              amount: s.amount,
              createdAt: s.createdAt,
            }),
          ),
        }),
      ),
      recentlyCollected: recentlyCollected.map((s) => ({
        _id: String(s._id),
        amount: s.amount,
        collectedAt: s.collectedAt,
        deliveryBoy:
          typeof s.deliveryBoy === 'object' && s.deliveryBoy !== null
            ? {
                name: (s.deliveryBoy as { name?: string }).name ?? 'Unknown',
                mobile: (s.deliveryBoy as { mobile?: string }).mobile ?? '',
              }
            : { name: 'Unknown', mobile: '' },
        collectedBy:
          typeof s.collectedBy === 'object' && s.collectedBy !== null
            ? (s.collectedBy as { name?: string }).name ?? 'Admin'
            : 'Admin',
        notes: s.notes ?? '',
      })),
    })
  } catch (error) {
    console.error('[COD Settlements GET] Error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/**
 * POST /api/admin/cod-settlements
 *
 * Mark a specific delivery boy's pending COD as collected.
 * Body: { deliveryBoyId: string, notes?: string }
 *   — marks ALL pending settlements for that delivery boy as collected
 *
 * OR: { settlementId: string, notes?: string }
 *   — marks a single settlement as collected
 */
export async function POST(request: NextRequest) {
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

    const body = await request.json()
    const adminId = new mongoose.Types.ObjectId(storeId)
    const storeObjectId = new mongoose.Types.ObjectId(storeId)
    const notes = typeof body.notes === 'string' ? body.notes.trim() : ''
    const now = new Date()

    if (body.settlementId) {
      // Mark single settlement
      const settlement = await CodSettlement.findOneAndUpdate(
        { _id: body.settlementId, status: 'pending', store: storeObjectId },
        {
          status: 'collected',
          collectedAt: now,
          collectedBy: adminId,
          notes,
        },
        { new: true },
      )

      if (!settlement) {
        return NextResponse.json(
          { error: 'Settlement not found or already collected' },
          { status: 404 },
        )
      }

      return NextResponse.json({
        message: 'Settlement marked as collected',
        collectedAmount: settlement.amount,
      })
    }

    if (body.deliveryBoyId) {
      // Mark all pending for a delivery boy
      const deliveryBoyId = new mongoose.Types.ObjectId(body.deliveryBoyId)
      const result = await CodSettlement.updateMany(
        { deliveryBoy: deliveryBoyId, status: 'pending', store: storeObjectId },
        {
          status: 'collected',
          collectedAt: now,
          collectedBy: adminId,
          notes,
        },
      )

      return NextResponse.json({
        message: `${result.modifiedCount} settlement(s) marked as collected`,
        collectedCount: result.modifiedCount,
      })
    }

    return NextResponse.json(
      { error: 'Provide either settlementId or deliveryBoyId' },
      { status: 400 },
    )
  } catch (error) {
    console.error('[COD Settlements POST] Error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

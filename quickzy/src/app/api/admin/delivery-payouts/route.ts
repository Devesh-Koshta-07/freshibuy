import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import {
  calculateDeliveryCommission,
  isDeliveryPayoutWindow,
  type DeliveryPayoutPreference,
  payoutCadenceFromWindow,
  resolveDeliveryPayoutStart,
  resolveOrderDeliveryDate,
} from '@/lib/deliveryFinance'
import { isAdminOrAbove } from '@/lib/rbac'
import DeliveryPayout from '@/models/deliveryPayout.model'
import Order from '@/models/order.model'
import User from '@/models/user.model'

type LeanDeliveredOrder = {
  _id: mongoose.Types.ObjectId
  assignedDeliveryBoy?: mongoose.Types.ObjectId | null
  totalAmount?: number | null
  deliveryAt?: Date | null
  updatedAt?: Date | null
  createdAt?: Date | null
}

const isObjectId = (value: string) => mongoose.Types.ObjectId.isValid(value)

const sumCommission = (orders: LeanDeliveredOrder[]) =>
  orders.reduce((total, order) => total + calculateDeliveryCommission(order.totalAmount ?? 0), 0)

const serializeDate = (value?: Date | null) => (value ? value.toISOString() : null)

export async function GET() {
  try {
    const session = await auth()
    if (!isAdminOrAbove(session?.user?.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const storeId = session?.user?.id
    if (!storeId) {
      return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
    }

    await connectDB()

    const [deliveredOrders, payouts] = await Promise.all([
      (Order.find({
        store: storeId,
        status: 'delivered',
        assignedDeliveryBoy: { $ne: null },
      })
        .select('_id assignedDeliveryBoy totalAmount deliveryAt updatedAt createdAt')
        .lean()) as Promise<LeanDeliveredOrder[]>,
      DeliveryPayout.find({ store: storeId })
        .sort({ paidAt: -1 })
        .populate('deliveryBoy', 'name mobile image')
        .populate('paidBy', 'name')
        .lean(),
    ])

    const deliveryBoyIds = Array.from(
      new Set(
        deliveredOrders
          .map((order) => (order.assignedDeliveryBoy ? String(order.assignedDeliveryBoy) : ''))
          .filter(Boolean),
      ),
    )

    const deliveryBoyDocsWithPreferences = deliveryBoyIds.length
      ? ((await User.find({ _id: { $in: deliveryBoyIds } })
          .select('name mobile image deliveryPayoutPreference')
          .lean()) as Array<{
          _id: mongoose.Types.ObjectId
          name?: string
          mobile?: string
          image?: string
          deliveryPayoutPreference?: DeliveryPayoutPreference
        }>)
      : []

    const deliveryBoyMeta = new Map(
      deliveryBoyDocsWithPreferences.map((doc) => [
        String(doc._id),
        {
          name: doc.name?.trim() || 'Delivery Partner',
          mobile: doc.mobile?.trim() || '',
          image: doc.image?.trim() || '',
          payoutPreference:
            doc.deliveryPayoutPreference === 'daily' ||
            doc.deliveryPayoutPreference === 'weekly' ||
            doc.deliveryPayoutPreference === 'monthly'
              ? doc.deliveryPayoutPreference
              : 'weekly',
        },
      ]),
    )

    const paidOrderIds = new Set<string>()
    const paidCommissionByBoy = new Map<string, number>()

    for (const payout of payouts) {
      const boyId = payout.deliveryBoy ? String(payout.deliveryBoy) : ''
      if (boyId) {
        paidCommissionByBoy.set(boyId, (paidCommissionByBoy.get(boyId) ?? 0) + (payout.commissionAmount ?? 0))
      }
      for (const orderId of Array.isArray(payout.orders) ? payout.orders : []) {
        if (orderId) paidOrderIds.add(String(orderId))
      }
    }

    const now = new Date()
    const todayStart = resolveDeliveryPayoutStart('today', now)
    const weekStart = resolveDeliveryPayoutStart('7days', now)
    const monthStart = resolveDeliveryPayoutStart('30days', now)

    const partnerMap = new Map<
      string,
      {
        deliveryBoyId: string
        deliveryBoyName: string
        deliveryBoyMobile: string
        deliveryBoyImage: string
        payoutPreference: DeliveryPayoutPreference
        deliveredOrderCount: number
        totalDeliveredValue: number
        outstandingOrderCount: number
        outstandingCommission: number
        todayCommissionAvailable: number
        weeklyCommissionAvailable: number
        monthlyCommissionAvailable: number
        paidCommission: number
        lastPaidAt: string | null
      }
    >()

    for (const order of deliveredOrders) {
      const deliveryBoyId = order.assignedDeliveryBoy ? String(order.assignedDeliveryBoy) : ''
      if (!deliveryBoyId) continue

      const meta = deliveryBoyMeta.get(deliveryBoyId) ?? {
        name: 'Delivery Partner',
        mobile: '',
        image: '',
        payoutPreference: 'weekly' as const,
      }

      const current =
        partnerMap.get(deliveryBoyId) ??
        {
          deliveryBoyId,
          deliveryBoyName: meta.name,
          deliveryBoyMobile: meta.mobile,
          deliveryBoyImage: meta.image,
          payoutPreference: meta.payoutPreference,
          deliveredOrderCount: 0,
          totalDeliveredValue: 0,
          outstandingOrderCount: 0,
          outstandingCommission: 0,
          todayCommissionAvailable: 0,
          weeklyCommissionAvailable: 0,
          monthlyCommissionAvailable: 0,
          paidCommission: paidCommissionByBoy.get(deliveryBoyId) ?? 0,
          lastPaidAt: null,
        }

      current.deliveredOrderCount += 1
      current.totalDeliveredValue += order.totalAmount ?? 0

      const commission = calculateDeliveryCommission(order.totalAmount ?? 0)
      const isPaid = paidOrderIds.has(String(order._id))
      const orderDate = resolveOrderDeliveryDate(order)

      if (!isPaid) {
        current.outstandingOrderCount += 1
        current.outstandingCommission += commission

        if (todayStart && orderDate && orderDate >= todayStart) {
          current.todayCommissionAvailable += commission
        }
        if (weekStart && orderDate && orderDate >= weekStart) {
          current.weeklyCommissionAvailable += commission
        }
        if (monthStart && orderDate && orderDate >= monthStart) {
          current.monthlyCommissionAvailable += commission
        }
      }

      partnerMap.set(deliveryBoyId, current)
    }

    for (const payout of payouts) {
      const deliveryBoyId =
        payout.deliveryBoy && typeof payout.deliveryBoy === 'object' && payout.deliveryBoy !== null
          ? String((payout.deliveryBoy as { _id?: mongoose.Types.ObjectId })._id ?? payout.deliveryBoy)
          : ''
      if (!deliveryBoyId) continue

      const current = partnerMap.get(deliveryBoyId)
      if (!current) {
        const meta = deliveryBoyMeta.get(deliveryBoyId) ?? {
          name: 'Delivery Partner',
          mobile: '',
          image: '',
          payoutPreference: 'weekly' as const,
        }
        partnerMap.set(deliveryBoyId, {
          deliveryBoyId,
          deliveryBoyName: meta.name,
          deliveryBoyMobile: meta.mobile,
          deliveryBoyImage: meta.image,
          payoutPreference: meta.payoutPreference,
          deliveredOrderCount: 0,
          totalDeliveredValue: 0,
          outstandingOrderCount: 0,
          outstandingCommission: 0,
          todayCommissionAvailable: 0,
          weeklyCommissionAvailable: 0,
          monthlyCommissionAvailable: 0,
          paidCommission: paidCommissionByBoy.get(deliveryBoyId) ?? 0,
          lastPaidAt: payout.paidAt ? new Date(payout.paidAt).toISOString() : null,
        })
        continue
      }
      if (!current.lastPaidAt && payout.paidAt) {
        current.lastPaidAt = new Date(payout.paidAt).toISOString()
      }
    }

    const partners = Array.from(partnerMap.values()).sort(
      (left, right) => right.outstandingCommission - left.outstandingCommission || right.deliveredOrderCount - left.deliveredOrderCount,
    )

    const recentPayouts = payouts.slice(0, 20).map((payout) => {
      const deliveryBoy =
        typeof payout.deliveryBoy === 'object' && payout.deliveryBoy !== null
          ? (payout.deliveryBoy as { _id?: mongoose.Types.ObjectId; name?: string; mobile?: string; image?: string })
          : null
      const paidBy =
        typeof payout.paidBy === 'object' && payout.paidBy !== null
          ? (payout.paidBy as { name?: string })
          : null

      return {
        _id: String(payout._id),
        deliveryBoyId: deliveryBoy?._id ? String(deliveryBoy._id) : '',
        deliveryBoyName: deliveryBoy?.name?.trim() || 'Delivery Partner',
        deliveryBoyMobile: deliveryBoy?.mobile?.trim() || '',
        deliveryBoyImage: deliveryBoy?.image?.trim() || '',
        deliveryOrderCount: payout.deliveryOrderCount ?? 0,
        totalOrderValue: payout.totalOrderValue ?? 0,
        commissionAmount: payout.commissionAmount ?? 0,
        commissionPercent: payout.commissionPercent ?? 0,
        cadence: payout.cadence ?? 'all',
        coveredFrom: serializeDate(payout.coveredFrom),
        coveredTo: serializeDate(payout.coveredTo),
        paidAt: serializeDate(payout.paidAt),
        paidBy: paidBy?.name?.trim() || 'Admin',
        notes: payout.notes ?? '',
      }
    })

    return NextResponse.json({
      totals: {
        outstandingCommission: partners.reduce((total, partner) => total + partner.outstandingCommission, 0),
        paidCommission: payouts.reduce((total, payout) => total + (payout.commissionAmount ?? 0), 0),
      },
      partners,
      recentPayouts,
    })
  } catch (error) {
    console.error('[admin delivery payouts] GET error', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!isAdminOrAbove(session?.user?.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const storeId = session?.user?.id
    if (!storeId) {
      return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
    }

    const body = (await request.json().catch(() => null)) as
      | {
          deliveryBoyId?: unknown
          window?: unknown
          notes?: unknown
        }
      | null

    const deliveryBoyId = typeof body?.deliveryBoyId === 'string' ? body.deliveryBoyId.trim() : ''
    const window = body?.window
    const notes = typeof body?.notes === 'string' ? body.notes.trim() : ''

    if (!deliveryBoyId || !isObjectId(deliveryBoyId)) {
      return NextResponse.json({ error: 'Invalid delivery boy id' }, { status: 400 })
    }

    if (!isDeliveryPayoutWindow(window)) {
      return NextResponse.json({ error: 'Invalid payout window' }, { status: 400 })
    }

    await connectDB()

    const [existingPayouts, deliveredOrders] = await Promise.all([
      DeliveryPayout.find({ store: storeId }).select('orders').lean(),
      (Order.find({
        store: storeId,
        status: 'delivered',
        assignedDeliveryBoy: deliveryBoyId,
      })
        .select('_id assignedDeliveryBoy totalAmount deliveryAt updatedAt createdAt')
        .lean()) as Promise<LeanDeliveredOrder[]>,
    ])

    const paidOrderIds = new Set<string>()
    for (const payout of existingPayouts) {
      for (const orderId of Array.isArray(payout.orders) ? payout.orders : []) {
        if (orderId) paidOrderIds.add(String(orderId))
      }
    }

    const startDate = resolveDeliveryPayoutStart(window)
    const eligibleOrders = deliveredOrders.filter((order) => {
      if (paidOrderIds.has(String(order._id))) return false
      if (!startDate) return true
      const orderDate = resolveOrderDeliveryDate(order)
      return Boolean(orderDate && orderDate >= startDate)
    })

    if (!eligibleOrders.length) {
      return NextResponse.json({ error: 'No unpaid deliveries matched this payout window' }, { status: 400 })
    }

    const totalOrderValue = eligibleOrders.reduce((total, order) => total + (order.totalAmount ?? 0), 0)
    const commissionAmount = sumCommission(eligibleOrders)
    const now = new Date()

    const payout = await DeliveryPayout.create({
      store: storeId,
      deliveryBoy: deliveryBoyId,
      orders: eligibleOrders.map((order) => order._id),
      deliveryOrderCount: eligibleOrders.length,
      totalOrderValue,
      commissionAmount,
      commissionPercent: 10,
      cadence: payoutCadenceFromWindow(window),
      coveredFrom: startDate,
      coveredTo: now,
      paidAt: now,
      paidBy: storeId,
      notes,
    })

    return NextResponse.json({
      message: 'Delivery payout recorded successfully',
      payout: {
        _id: String(payout._id),
        deliveryBoyId,
        deliveryOrderCount: payout.deliveryOrderCount,
        totalOrderValue: payout.totalOrderValue,
        commissionAmount: payout.commissionAmount,
        cadence: payout.cadence,
        paidAt: payout.paidAt.toISOString(),
      },
    })
  } catch (error) {
    console.error('[admin delivery payouts] POST error', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

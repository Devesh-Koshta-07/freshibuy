import { NextResponse } from 'next/server'

import { auth } from '@/auth'
import { syncCodSettlements } from '@/lib/codSettlements'
import connectDB from '@/lib/db'
import { calculateDeliveryCommission, resolveOrderDeliveryDate } from '@/lib/deliveryFinance'
import CodSettlement from '@/models/codSettlement.model'
import DeliveryPayout from '@/models/deliveryPayout.model'
import Order from '@/models/order.model'
import User from '@/models/user.model'

type LeanDeliveredOrder = {
  _id: string
  totalAmount?: number | null
  paymentMethod?: 'cod' | 'online'
  createdAt?: Date | null
  updatedAt?: Date | null
  deliveryAt?: Date | null
  address?: {
    fullName?: string
    city?: string
  }
  items?: Array<{ quantity?: number }>
}

type LeanSettlement = {
  _id: string
  order?: string
  amount?: number | null
  status?: 'pending' | 'collected'
  createdAt?: Date | null
  collectedAt?: Date | null
  notes?: string
}

type LeanPayout = {
  _id: string
  orders?: string[]
  commissionAmount?: number | null
  cadence?: 'daily' | 'weekly' | 'monthly' | 'all'
  paidAt?: Date | null
  notes?: string
}

const isoDateKey = (value: Date) => value.toISOString().slice(0, 10)

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

export async function GET() {
  try {
    const session = await auth()
    if (session?.user?.role !== 'deliveryboy' && session?.user?.role !== 'deliveryBoy') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    await connectDB()
    await syncCodSettlements()

    const deliveryBoyId = session.user.id

    const [orders, settlements, payouts, deliveryBoy] = await Promise.all([
      (Order.find({
        assignedDeliveryBoy: deliveryBoyId,
        status: 'delivered',
      })
        .sort({ deliveryAt: -1, updatedAt: -1, createdAt: -1 })
        .select('totalAmount paymentMethod createdAt updatedAt deliveryAt address.fullName address.city items')
        .lean()) as Promise<LeanDeliveredOrder[]>,
      (CodSettlement.find({ deliveryBoy: deliveryBoyId })
        .sort({ collectedAt: -1, createdAt: -1 })
        .select('order amount status createdAt collectedAt notes')
        .lean()) as Promise<LeanSettlement[]>,
      (DeliveryPayout.find({ deliveryBoy: deliveryBoyId })
        .sort({ paidAt: -1 })
        .select('orders commissionAmount cadence paidAt notes')
        .lean()) as Promise<LeanPayout[]>,
      User.findById(deliveryBoyId).select('deliveryPayoutPreference').lean(),
    ])

    const paidOrderIds = new Set<string>()
    payouts.forEach((payout) => {
      ;(payout.orders ?? []).forEach((orderId) => {
        if (orderId) paidOrderIds.add(String(orderId))
      })
    })

    const settlementByOrderId = new Map<string, LeanSettlement>()
    settlements.forEach((settlement) => {
      if (settlement.order) settlementByOrderId.set(String(settlement.order), settlement)
    })

    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const startOfYesterday = new Date(startOfToday)
    startOfYesterday.setDate(startOfYesterday.getDate() - 1)
    const startOf7Days = new Date(startOfToday)
    startOf7Days.setDate(startOf7Days.getDate() - 7)
    const startOf30Days = new Date(startOfToday)
    startOf30Days.setDate(startOf30Days.getDate() - 30)

    const aggregateOrdersForPeriod = (startDate?: Date, endDate?: Date) => {
      const filteredOrders = orders.filter((order) => {
        const orderDate = resolveOrderDeliveryDate(order)
        if (!orderDate) return !startDate
        if (startDate && orderDate < startDate) return false
        if (endDate && orderDate >= endDate) return false
        return true
      })

      const orderIds = new Set(filteredOrders.map((order) => String(order._id)))
      const codPendingForPeriod = sum(
        settlements
          .filter((settlement) => settlement.status === 'pending' && settlement.order && orderIds.has(String(settlement.order)))
          .map((settlement) => settlement.amount ?? 0),
      )
      const commissionPaidForPeriod = sum(
        payouts
          .filter((payout) => {
            if (!payout.paidAt) return false
            if (startDate && payout.paidAt < startDate) return false
            if (endDate && payout.paidAt >= endDate) return false
            return true
          })
          .map((payout) => payout.commissionAmount ?? 0),
      )

      return {
        totalOrderValue: sum(filteredOrders.map((order) => order.totalAmount ?? 0)),
        totalOrders: filteredOrders.length,
        commission: sum(filteredOrders.map((order) => calculateDeliveryCommission(order.totalAmount ?? 0))),
        commissionPending: sum(
          filteredOrders
            .filter((order) => !paidOrderIds.has(String(order._id)))
            .map((order) => calculateDeliveryCommission(order.totalAmount ?? 0)),
        ),
        commissionPaid: commissionPaidForPeriod,
        codCash: sum(
          filteredOrders
            .filter((order) => order.paymentMethod === 'cod')
            .map((order) => order.totalAmount ?? 0),
        ),
        codToReturn: codPendingForPeriod,
        codOrders: filteredOrders.filter((order) => order.paymentMethod === 'cod').length,
        onlineOrders: filteredOrders.filter((order) => order.paymentMethod === 'online').length,
        commissionPercent: 10,
      }
    }

    const periods = {
      today: aggregateOrdersForPeriod(startOfToday),
      yesterday: aggregateOrdersForPeriod(startOfYesterday, startOfToday),
      sevenDays: aggregateOrdersForPeriod(startOf7Days),
      thirtyDays: aggregateOrdersForPeriod(startOf30Days),
      lifetime: aggregateOrdersForPeriod(),
    }

    const dailyTrendMap = new Map<
      string,
      {
        date: string
        orderValue: number
        commissionEarned: number
        codCollected: number
        moneyGivenToAdmin: number
        paidByAdmin: number
      }
    >()

    const ensureTrendRow = (dateKey: string) => {
      const existing = dailyTrendMap.get(dateKey)
      if (existing) return existing
      const row = {
        date: dateKey,
        orderValue: 0,
        commissionEarned: 0,
        codCollected: 0,
        moneyGivenToAdmin: 0,
        paidByAdmin: 0,
      }
      dailyTrendMap.set(dateKey, row)
      return row
    }

    orders.forEach((order) => {
      const orderDate = resolveOrderDeliveryDate(order)
      if (!orderDate || orderDate < startOf30Days) return
      const row = ensureTrendRow(isoDateKey(orderDate))
      row.orderValue += order.totalAmount ?? 0
      row.commissionEarned += calculateDeliveryCommission(order.totalAmount ?? 0)
      if (order.paymentMethod === 'cod') {
        row.codCollected += order.totalAmount ?? 0
      }
    })

    settlements.forEach((settlement) => {
      if (settlement.status !== 'collected' || !settlement.collectedAt) return
      if (settlement.collectedAt < startOf30Days) return
      const row = ensureTrendRow(isoDateKey(settlement.collectedAt))
      row.moneyGivenToAdmin += settlement.amount ?? 0
    })

    payouts.forEach((payout) => {
      if (!payout.paidAt || payout.paidAt < startOf30Days) return
      const row = ensureTrendRow(isoDateKey(payout.paidAt))
      row.paidByAdmin += payout.commissionAmount ?? 0
    })

    const recentDeliveries = orders.slice(0, 12).map((order) => {
      const settlement = settlementByOrderId.get(String(order._id))
      return {
        _id: String(order._id),
        totalAmount: order.totalAmount ?? 0,
        paymentMethod: order.paymentMethod ?? 'cod',
        commission: calculateDeliveryCommission(order.totalAmount ?? 0),
        deliveryAt: resolveOrderDeliveryDate(order)?.toISOString() ?? null,
        customerName: order.address?.fullName ?? 'Customer',
        city: order.address?.city ?? '',
        itemCount: (order.items ?? []).reduce((total, item) => total + Math.max(1, item.quantity ?? 1), 0),
        payoutStatus: paidOrderIds.has(String(order._id)) ? 'paid' : 'pending',
        cashToAdminStatus:
          order.paymentMethod === 'cod'
            ? settlement?.status === 'collected'
              ? 'collected'
              : 'pending'
            : 'not_applicable',
      }
    })

    const recentCollections = settlements
      .filter((settlement) => settlement.status === 'collected')
      .slice(0, 12)
      .map((settlement) => ({
        _id: String(settlement._id),
        amount: settlement.amount ?? 0,
        collectedAt: settlement.collectedAt?.toISOString() ?? null,
        notes: settlement.notes ?? '',
      }))

    const recentPayouts = payouts.slice(0, 12).map((payout) => ({
      _id: String(payout._id),
      amount: payout.commissionAmount ?? 0,
      cadence: payout.cadence ?? 'all',
      paidAt: payout.paidAt?.toISOString() ?? null,
      notes: payout.notes ?? '',
      orderCount: Array.isArray(payout.orders) ? payout.orders.length : 0,
    }))

    return NextResponse.json({
      payoutPreference:
        typeof deliveryBoy?.deliveryPayoutPreference === 'string' ? deliveryBoy.deliveryPayoutPreference : 'weekly',
      periods,
      balances: {
        commissionPendingFromAdmin: periods.lifetime.commissionPending,
        commissionPaidByAdmin: sum(payouts.map((payout) => payout.commissionAmount ?? 0)),
        codPendingToAdmin: sum(
          settlements.filter((settlement) => settlement.status === 'pending').map((settlement) => settlement.amount ?? 0),
        ),
        moneyGivenToAdmin: sum(
          settlements.filter((settlement) => settlement.status === 'collected').map((settlement) => settlement.amount ?? 0),
        ),
      },
      dailyTrend: Array.from(dailyTrendMap.values()).sort((left, right) => left.date.localeCompare(right.date)),
      recentDeliveries,
      recentCollections,
      recentPayouts,
    })
  } catch (error) {
    console.error('[delivery earnings] Error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

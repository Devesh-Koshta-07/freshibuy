import { redirect } from 'next/navigation'
import type { ComponentProps } from 'react'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import Order from '@/models/order.model'
import User from '@/models/user.model'
import mongoose from 'mongoose'

import OrderSuccessClient from './OrderSuccessClient'

export default async function OrderSuccessPage({
  searchParams,
}: {
  searchParams?: { orderId?: string | string[]; groupId?: string | string[] } | Promise<{ orderId?: string | string[]; groupId?: string | string[] }>
}) {
  await connectDB()
  const session = await auth()
  const userId = session?.user?.id

  if (!userId) {
    redirect('/signin')
  }

  const resolvedSearchParams = await searchParams
  const rawOrderId = resolvedSearchParams?.orderId
  const orderId = Array.isArray(rawOrderId) ? rawOrderId[0] : rawOrderId

  const rawGroupId = resolvedSearchParams?.groupId
  const groupId = Array.isArray(rawGroupId) ? rawGroupId[0] : rawGroupId

  const user = await User.findById(userId).select('-password')
  if (!user) {
    redirect('/signin')
  }

  let order: Record<string, unknown> | null = null
  let orders: Record<string, unknown>[] | null = null

  if (groupId && mongoose.Types.ObjectId.isValid(groupId)) {
    const groupOrders = (await Order.find({ user: userId, groupId }).sort({ createdAt: -1 }).lean()) as Record<
      string,
      unknown
    >[]
    if (groupOrders.length) {
      orders = groupOrders
      order = groupOrders[0] ?? null
    }
  }

  if (!order && orderId && mongoose.Types.ObjectId.isValid(orderId)) {
    const candidate = (await Order.findById(orderId).lean()) as Record<string, unknown> | null
    if (candidate && String(candidate.user) === userId) {
      order = candidate
    }
  }

  if (!order) {
    order = (await Order.findOne({ user: userId }).sort({ createdAt: -1 }).lean()) as
      | Record<string, unknown>
      | null
  }

  const plainUser = JSON.parse(JSON.stringify(user))
  const plainOrder = order ? JSON.parse(JSON.stringify(order)) : undefined
  const plainOrders = orders ? (JSON.parse(JSON.stringify(orders)) as Array<Record<string, unknown>>) : undefined
  return <OrderSuccessClient user={plainUser} order={plainOrder} orders={plainOrders as unknown as ComponentProps<typeof OrderSuccessClient>["orders"]} />
}



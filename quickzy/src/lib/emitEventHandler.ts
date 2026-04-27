import 'server-only'

import { REALTIME_EVENTS } from '@/lib/realtimeEvents'

type EmitEventPayload = {
  event: string
  data?: unknown
  socketId?: string
  room?: string
  rooms?: string[]
}

type OrderRealtimeDoc = {
  _id?: unknown
  user?: unknown
  store?: unknown
  groupId?: unknown
  assignment?: unknown
  assignedDeliveryBoy?: unknown
  status?: unknown
}

type EmitOrderRealtimeOptions = {
  orders: OrderRealtimeDoc[]
  reason?: string
  deliveryBoyIds?: Array<string | null | undefined>
}

const SOCKET_SERVER_URL = (process.env.SOCKET_SERVER_URL ?? process.env.NEXT_PUBLIC_SOCKET_SERVER ?? '').replace(
  /\/$/,
  '',
)

const toId = (value: unknown) => {
  if (!value) return null
  if (typeof value === 'string') return value
  if (typeof value === 'object' && value !== null && '_id' in value) {
    const nested = (value as { _id?: unknown })._id
    return nested ? String(nested) : null
  }
  return String(value)
}

const uniqueStrings = (values: Array<string | null | undefined>) =>
  Array.from(new Set(values.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)))

async function postNotify(payload: EmitEventPayload) {
  if (!SOCKET_SERVER_URL) return false

  try {
    const response = await fetch(`${SOCKET_SERVER_URL}/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
    })

    if (!response.ok) {
      const body = await response.text().catch(() => '')
      console.error('[realtime] notify failed', response.status, body)
      return false
    }

    return true
  } catch (error) {
    console.error('[realtime] notify request failed', error)
    return false
  }
}

async function emitEventHandler(
  eventOrPayload: string | EmitEventPayload,
  data?: unknown,
  socketId?: string,
) {
  const payload =
    typeof eventOrPayload === 'string'
      ? { event: eventOrPayload, data, socketId }
      : eventOrPayload

  return postNotify(payload)
}

export async function emitOrderRealtime({ orders, reason, deliveryBoyIds = [] }: EmitOrderRealtimeOptions) {
  const list = Array.isArray(orders) ? orders : []
  if (!list.length) return

  const adminRooms = uniqueStrings(list.map((order) => toId(order.store)).map((id) => (id ? `user:${id}` : null)))
  const userRooms = uniqueStrings(list.map((order) => toId(order.user)).map((id) => (id ? `user:${id}` : null)))
  const deliveryRooms = uniqueStrings(
    [
      ...list.map((order) => toId(order.assignedDeliveryBoy)),
      ...deliveryBoyIds,
    ].map((id) => (id ? `user:${id}` : null)),
  )

  const payload = {
    reason: reason ?? 'order-updated',
    emittedAt: new Date().toISOString(),
    orderIds: uniqueStrings(list.map((order) => toId(order._id))),
    groupIds: uniqueStrings(list.map((order) => toId(order.groupId))),
    assignmentIds: uniqueStrings(list.map((order) => toId(order.assignment))),
  }
  const shouldBroadcastDeliveryRefresh =
    deliveryRooms.length > 0 ||
    payload.assignmentIds.length > 0 ||
    reason === 'assignment-broadcasted' ||
    reason === 'assignment-accepted' ||
    reason === 'assignment-rejected' ||
    reason === 'assignment-exhausted' ||
    reason === 'partner-assigned'

  await Promise.allSettled([
    adminRooms.length
      ? postNotify({
          rooms: adminRooms,
          event: REALTIME_EVENTS.adminOrdersRefresh,
          data: payload,
        })
      : Promise.resolve(false),
    userRooms.length
      ? postNotify({
          rooms: userRooms,
          event: REALTIME_EVENTS.userOrdersRefresh,
          data: payload,
        })
      : Promise.resolve(false),
    deliveryRooms.length
      ? postNotify({
          rooms: deliveryRooms,
          event: REALTIME_EVENTS.deliveryAssignmentsRefresh,
          data: payload,
        })
      : Promise.resolve(false),
    shouldBroadcastDeliveryRefresh
      ? postNotify({
          room: 'role:deliveryboy',
          event: REALTIME_EVENTS.deliveryAssignmentsRefresh,
          data: payload,
        })
      : Promise.resolve(false),
    postNotify({
      room: 'role:admin',
      event: REALTIME_EVENTS.adminOrdersRefresh,
      data: payload,
    }),
    postNotify({
      room: 'role:admin',
      event: REALTIME_EVENTS.adminSidebarRefresh,
      data: payload,
    }),
  ])
}

export async function emitAdminSidebarRefresh(reason?: string, data?: Record<string, unknown>) {
  return postNotify({
    room: 'role:admin',
    event: REALTIME_EVENTS.adminSidebarRefresh,
    data: {
      reason: reason ?? 'admin-sidebar-updated',
      emittedAt: new Date().toISOString(),
      ...(data ?? {}),
    },
  })
}

export default emitEventHandler

import type { Types } from 'mongoose'

export const DELIVERY_COMMISSION_PERCENT = 10

export const DELIVERY_PAYOUT_WINDOWS = ['today', '7days', '30days', 'all'] as const

export type DeliveryPayoutWindow = (typeof DELIVERY_PAYOUT_WINDOWS)[number]

export const DELIVERY_PAYOUT_PREFERENCES = ['daily', 'weekly', 'monthly'] as const

export type DeliveryPayoutPreference = (typeof DELIVERY_PAYOUT_PREFERENCES)[number]

export const isDeliveryPayoutWindow = (value: unknown): value is DeliveryPayoutWindow =>
  typeof value === 'string' && (DELIVERY_PAYOUT_WINDOWS as readonly string[]).includes(value)

export const isDeliveryPayoutPreference = (value: unknown): value is DeliveryPayoutPreference =>
  typeof value === 'string' && (DELIVERY_PAYOUT_PREFERENCES as readonly string[]).includes(value)

export const payoutCadenceFromWindow = (window: DeliveryPayoutWindow) => {
  switch (window) {
    case 'today':
      return 'daily' as const
    case '7days':
      return 'weekly' as const
    case '30days':
      return 'monthly' as const
    default:
      return 'all' as const
  }
}

export const payoutWindowFromPreference = (preference: DeliveryPayoutPreference): DeliveryPayoutWindow => {
  switch (preference) {
    case 'daily':
      return 'today'
    case 'weekly':
      return '7days'
    case 'monthly':
      return '30days'
  }
}

export const deliveryPayoutPreferenceLabel = (preference: DeliveryPayoutPreference) => {
  switch (preference) {
    case 'daily':
      return 'Daily'
    case 'weekly':
      return 'Weekly'
    case 'monthly':
      return 'Monthly'
  }
}

export const calculateDeliveryCommission = (amount: number) =>
  Math.max(0, Math.round((Number.isFinite(amount) ? amount : 0) * (DELIVERY_COMMISSION_PERCENT / 100)))

export const resolveDeliveryPayoutStart = (window: DeliveryPayoutWindow, now = new Date()) => {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())

  switch (window) {
    case 'today':
      return startOfToday
    case '7days': {
      const date = new Date(startOfToday)
      date.setDate(date.getDate() - 7)
      return date
    }
    case '30days': {
      const date = new Date(startOfToday)
      date.setDate(date.getDate() - 30)
      return date
    }
    default:
      return null
  }
}

export const resolveOrderDeliveryDate = (order: {
  deliveryAt?: Date | string | null
  updatedAt?: Date | string | null
  createdAt?: Date | string | null
}) => {
  const candidates = [order.deliveryAt, order.updatedAt, order.createdAt]

  for (const candidate of candidates) {
    if (!candidate) continue
    const date = candidate instanceof Date ? candidate : new Date(candidate)
    if (!Number.isNaN(date.getTime())) return date
  }

  return null
}

export const objectIdStrings = (values: Array<Types.ObjectId | string | null | undefined>) =>
  values
    .map((value) => (value ? String(value) : ''))
    .filter(Boolean)

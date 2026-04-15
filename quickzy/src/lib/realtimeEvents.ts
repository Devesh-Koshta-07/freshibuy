export const REALTIME_EVENTS = {
  adminOrdersRefresh: 'admin:orders:refresh',
  adminSidebarRefresh: 'admin:sidebar:refresh',
  userOrdersRefresh: 'user:orders:refresh',
  deliveryAssignmentsRefresh: 'delivery:assignments:refresh',
  deliveryPartnerPresenceChanged: 'delivery:partner:presence',
  deliveryLocationUpdated: 'delivery:location:update',
} as const

export type RealtimeEventName = (typeof REALTIME_EVENTS)[keyof typeof REALTIME_EVENTS]

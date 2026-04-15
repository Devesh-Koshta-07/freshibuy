import CodSettlement from '@/models/codSettlement.model'
import Order from '@/models/order.model'

export async function syncCodSettlements() {
  try {
    const codOrders = await Order.find({
      status: 'delivered',
      paymentMethod: 'cod',
      assignedDeliveryBoy: { $ne: null },
    })
      .select('_id totalAmount assignedDeliveryBoy')
      .lean()

    if (!codOrders.length) return

    const existingOrderIds = new Set(
      (
        await CodSettlement.find({
          order: { $in: codOrders.map((order) => order._id) },
        })
          .select('order')
          .lean()
      ).map((settlement) => String(settlement.order)),
    )

    const newSettlements = codOrders
      .filter((order) => !existingOrderIds.has(String(order._id)))
      .map((order) => ({
        deliveryBoy: order.assignedDeliveryBoy,
        order: order._id,
        amount: order.totalAmount ?? 0,
        status: 'pending' as const,
      }))

    if (newSettlements.length) {
      await CodSettlement.insertMany(newSettlements, { ordered: false }).catch(() => {
        return
      })
    }
  } catch (error) {
    console.error('[syncCodSettlements] Error:', error)
  }
}

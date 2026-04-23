import CodSettlement from '@/models/codSettlement.model'
import Order from '@/models/order.model'

export async function syncCodSettlements() {
  try {
    const codOrders = await Order.find({
      status: 'delivered',
      paymentMethod: 'cod',
      assignedDeliveryBoy: { $ne: null },
    })
      .select('_id totalAmount assignedDeliveryBoy store')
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

    if (codOrders.some((order) => order.store && existingOrderIds.has(String(order._id)))) {
      await Promise.all(
        codOrders
          .filter((order) => order.store && existingOrderIds.has(String(order._id)))
          .map((order) =>
            CodSettlement.updateOne(
              { order: order._id, $or: [{ store: { $exists: false } }, { store: null }] },
              { $set: { store: order.store } },
            ),
          ),
      ).catch(() => {
        return
      })
    }

    const newSettlements = codOrders
      .filter((order) => !existingOrderIds.has(String(order._id)))
      .map((order) => ({
        store: order.store,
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

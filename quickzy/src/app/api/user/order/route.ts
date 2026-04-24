import { auth } from "@/auth";
import connectDB from "@/lib/db";
import { calculateDeliveryEta } from "@/lib/deliveryEta";
import { emitOrderRealtime } from "@/lib/emitEventHandler";
import { OrderValidationError, resolveMultiStoreOrderPayload } from "@/lib/storeOrder";
import { getUserOrdersView } from "@/lib/userOrders";
import { getPlatformCommissionPercent } from "@/lib/marketplace/settings";
import Grocery from "@/models/grocery.model";
import Order from "@/models/order.model";
import User from "@/models/user.model";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
    try {
         await connectDB()
         const session = await auth()
         const userId = session?.user?.id

         if (!userId) {
              return NextResponse.json({ message: "Unauthenticated" }, { status: 401 })
         }

         const orderId =
              request.nextUrl.searchParams.get("orderId") ?? request.nextUrl.searchParams.get("id")
         const groupId = request.nextUrl.searchParams.get("groupId")
         const wantsAll = request.nextUrl.searchParams.get("all")

         if (wantsAll === "1" || wantsAll === "true") {
              const orders = await getUserOrdersView(userId)
              return NextResponse.json({ orders }, { status: 200 })
         }

         if (groupId) {
              if (!mongoose.Types.ObjectId.isValid(groupId)) {
                   return NextResponse.json({ message: "Invalid group id" }, { status: 400 })
              }

              const orders = await Order.find({ user: userId, groupId }).sort({ createdAt: -1 }).populate('assignedDeliveryBoy', 'name mobile image isOnline').lean()
              if (!orders.length) {
                   return NextResponse.json({ message: "Order not found" }, { status: 404 })
              }

              return NextResponse.json({ orders }, { status: 200 })
         }

         if (orderId) {
              if (!mongoose.Types.ObjectId.isValid(orderId)) {
                   return NextResponse.json({ message: "Invalid order id" }, { status: 400 })
              }

              const order = await Order.findById(orderId).populate('assignedDeliveryBoy', 'name mobile image isOnline').lean()
              if (!order || String(order.user) !== userId) {
                   return NextResponse.json({ message: "Order not found" }, { status: 404 })
              }

              return NextResponse.json(order, { status: 200 })
         }

         const latestOrder = await Order.findOne({ user: userId }).sort({ createdAt: -1 }).populate('assignedDeliveryBoy', 'name mobile image isOnline').lean()
         if (!latestOrder) {
              return NextResponse.json({ message: "Order not found" }, { status: 404 })
         }

         return NextResponse.json(latestOrder, { status: 200 })
    } catch (error){
         return NextResponse.json(
               {message:`get order error ${error}`},
               {status:500}
           )

    }
}

export async function POST(request:NextRequest) {
    try {
         await connectDB()
         const session = await auth()
         const userId = session?.user?.id

         if (!userId) {
              return NextResponse.json({ message: "Unauthenticated" }, { status: 401 })
         }

         const body = (await request.json().catch(() => null)) as
              | { items?: unknown; paymentMethod?: unknown; address?: unknown }
              | null

         const items = body?.items
         const paymentMethod = body?.paymentMethod
         const address = body?.address

         if (!items || !paymentMethod || !address) {
              return NextResponse.json({ message: "please send all credentials" }, { status: 400 })
         }

         if (paymentMethod !== "cod" && paymentMethod !== "online") {
              return NextResponse.json({ message: "Invalid payment method" }, { status: 400 })
         }

         const user=await User.findById(userId)
         if(!user){
              return NextResponse.json({ message: "user not found" }, { status: 400 })
         }

         const resolved = await resolveMultiStoreOrderPayload(items)
         const groupId = new mongoose.Types.ObjectId()
         const platformCommissionPercent = await getPlatformCommissionPercent()

         const decremented: Array<{ grocery: mongoose.Types.ObjectId; quantity: number }> = []
         try {
              for (const order of resolved.orders) {
                   for (const item of order.items) {
                        const result = await Grocery.updateOne(
                             { _id: item.grocery, isActive: true, stock: { $gte: item.quantity } },
                             { $inc: { stock: -item.quantity } },
                        )
                        if (!result.modifiedCount) {
                             throw new OrderValidationError(`Insufficient stock for ${item.name}`)
                        }
                        decremented.push({ grocery: item.grocery, quantity: item.quantity })
                   }
              }

              const docs = resolved.orders.map((order) => ({
                   user: userId,
                   store: order.store,
                   groupId,
                   items: order.items.map((item) => ({ ...item, platformCommissionPercent })),
                   paymentMethod,
                   totalAmount: order.totalAmount,
                   address,
              }))

              const createdOrders = await Order.insertMany(docs, { ordered: true })

              await emitOrderRealtime({
                   orders: createdOrders,
                   reason: paymentMethod === "cod" ? "order-created" : "order-created-awaiting-payment",
              })

              // ── Calculate delivery ETA for each order's store ──
              const deliveryAddr = address as { latitude?: number; longitude?: number };
              const deliveryLat = typeof deliveryAddr.latitude === "number" ? deliveryAddr.latitude : 0;
              const deliveryLng = typeof deliveryAddr.longitude === "number" ? deliveryAddr.longitude : 0;

              let etaResult = null;
              if (deliveryLat && deliveryLng) {
                   // Get the first store's location for ETA (orders are typically from one store)
                   const storeIds = [...new Set(resolved.orders.map((o) => String(o.store)))];
                   const storeDocs = await User.find({ _id: { $in: storeIds } })
                        .select("storeProfile")
                        .lean() as unknown as Array<Record<string, unknown>>;

                   if (storeDocs.length > 0) {
                        const storeProfile = (storeDocs[0].storeProfile ?? {}) as Record<string, unknown>;
                        const storeLat = typeof storeProfile.latitude === "number" ? storeProfile.latitude : 0;
                        const storeLng = typeof storeProfile.longitude === "number" ? storeProfile.longitude : 0;
                        const baseEtaMinutes = typeof storeProfile.baseEtaMinutes === "number" ? storeProfile.baseEtaMinutes : 15;

                        if (storeLat && storeLng) {
                             etaResult = await calculateDeliveryEta({
                                  storeLat,
                                  storeLng,
                                  deliveryLat,
                                  deliveryLng,
                                  baseEtaMinutes,
                             });
                        }
                   }
              }

              return NextResponse.json(
                   {
                        groupId: String(groupId),
                        orders: createdOrders,
                        grandTotal: resolved.grandTotal,
                        deliveryEta: etaResult
                             ? {
                                  etaMinutes: etaResult.etaMinutes,
                                  distanceKm: etaResult.distanceKm,
                             }
                             : null,
                   },
                   { status: 201 },
              )
         } catch (inner) {
              for (const entry of decremented) {
                   try {
                        await Grocery.updateOne({ _id: entry.grocery }, { $inc: { stock: entry.quantity } })
                   } catch {
                        // ignore rollback errors
                   }
              }
              throw inner
         }
    } catch (error){
         if (error instanceof OrderValidationError) {
              return NextResponse.json({ message: error.message }, { status: error.status })
         }
         return NextResponse.json(
                {message:`place order error ${error}`},
                {status:500}
            )

    }
    
}

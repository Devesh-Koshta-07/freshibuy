import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { auth } from "@/auth";
import { emitOrderRealtime } from "@/lib/emitEventHandler";
import { OrderValidationError, resolveMultiStoreOrderPayload } from "@/lib/storeOrder";
import { getPlatformCommissionPercent } from "@/lib/marketplace/settings";
import User from "@/models/user.model";
import Order from "@/models/order.model";
import Grocery from "@/models/grocery.model";
import Stripe from "stripe";
import mongoose from "mongoose";
 


const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export async function POST(request:NextRequest) {
    try{
     await connectDB()
             const authSession = await auth()
             const userId = authSession?.user?.id
    
             if (!userId) {
                  return NextResponse.json({ message: "Unauthenticated" }, { status: 401 })
             }
    
             const body = (await request.json().catch(() => null)) as
                | { items?: unknown; paymentMethod?: unknown; address?: unknown }
                | null

             const items = body?.items
             const paymentMethod = body?.paymentMethod
             const address = body?.address

             if(!items|| !paymentMethod || !address){
                  return NextResponse.json(
                     {message:"please send all credentials"},
                     {status:400}
                  )
             }

             if (paymentMethod !== "cod" && paymentMethod !== "online") {
                  return NextResponse.json({ message: "Invalid payment method" }, { status: 400 })
             }
             const user=await User.findById(userId)
             if(!user){
                return NextResponse.json(
                    {message:"user not found"},
                    {status:400}
                )
             }

             const resolved = await resolveMultiStoreOrderPayload(items)
             const groupId = new mongoose.Types.ObjectId()
             const platformCommissionPercent = await getPlatformCommissionPercent()

             const decremented: Array<{ grocery: mongoose.Types.ObjectId; quantity: number }> = []
             let createdOrders: Array<{ _id: unknown }> = []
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

                createdOrders = await Order.insertMany(docs, { ordered: true })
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

             try{
                const origin = request.nextUrl.origin
                const stripeSession = await stripe.checkout.sessions.create({
                   payment_method_types:["card"],
                   mode:"payment",
                   success_url:`${origin}/user/cart/order-success?groupId=${encodeURIComponent(String(groupId))}`,
                   cancel_url:`${origin}/user/cart/order-failed?groupId=${encodeURIComponent(String(groupId))}`,
                   line_items:[
                       {
                           price_data:{
                               currency:'inr',
                               product_data:{
                                   name:'FRESHIBY Order Payment',
                               },
                               unit_amount: Math.round(resolved.grandTotal * 100),
                           },
                           quantity:1
                       },

                   ],
                   metadata: {
                       groupId: String(groupId),
                       orderIds: JSON.stringify(createdOrders.map((x) => String(x._id))),
                   }
                })
                await emitOrderRealtime({
                    orders: createdOrders,
                    reason: "order-created-awaiting-payment",
                })
                return NextResponse.json({url: stripeSession.url, groupId: String(groupId)},{status:200})
             } catch(inner){
                for (const entry of decremented) {
                     try {
                          await Grocery.updateOne({ _id: entry.grocery }, { $inc: { stock: entry.quantity } })
                     } catch {
                          // ignore rollback errors
                     }
                }
                try{
                    await Order.deleteMany({ groupId, user: userId })
                }catch{
                    // ignore rollback errors
                }
                throw inner
             }
    } catch(error){
        if (error instanceof OrderValidationError) {
            return NextResponse.json({ message: error.message }, { status: error.status })
        }
        return NextResponse.json(
            {message:`order payment error ${error}`},
            {status:500}
        )

    }
}

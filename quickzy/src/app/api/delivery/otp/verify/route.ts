import connectDB from "@/lib/db";
import { emitOrderRealtime } from "@/lib/emitEventHandler";
import DeliveryAssignment from "@/models/deliveryAssignment.model";
import Order from "@/models/order.model";

import { NextRequest, NextResponse } from "next/server";

export async function POST(request:NextRequest){
    try{
            await connectDB()
            const {orderId,otp}=await request.json()
            if(!orderId || !otp){
                return NextResponse.json(
                    {message:"orderId or OTP not found"},
                    {status:400}
                )
            }
            const order=await Order.findById(orderId)
            if(!order){
                return NextResponse.json(
                    {message:"order not found"},
                    {status:400}
                )
            }
            if(order.deliveryOtp!==otp){
                 return NextResponse.json(
                    {message:"Incorrect or expired OTP"},
                    {status:400}
                  )
            }
            order.status="delivered"
            order.deliveryOtpVerification=true
            order.deliveredAt=new Date()

            // Auto-mark COD orders as paid on delivery confirmation
            if(order.paymentMethod === "cod"){
                order.isPaid = true
            }

            await order.save()

            const deliveryBoyId = order.assignedDeliveryBoy ? String(order.assignedDeliveryBoy) : undefined

            await DeliveryAssignment.updateOne(
                {order:orderId},
                {$set:{assignedTo:null,status:"completed"}}
            )

            // Emit realtime events so all dashboards update instantly
            await emitOrderRealtime({
                orders: [order],
                reason: "order-delivered",
                deliveryBoyIds: deliveryBoyId ? [deliveryBoyId] : [],
            })

            return NextResponse.json(
                {message:"order delivered successfully"},
                {status:200}
            )
    }catch(error){
        return NextResponse.json(
            {message:`verify otp error ${error}`},
            {status:500}
        )
    }
}
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { auth } from "@/auth";
import Grocery from "@/models/grocery.model";
import Order from "@/models/order.model";

export async function POST(request: NextRequest) {
    try {
        await connectDB();
        const authSession = await auth();
        const userId = authSession?.user?.id;
        
        if (!userId) {
            return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
        }

        const body = await request.json().catch(() => null);
        const groupId = body?.groupId;

        if (!groupId) {
            return NextResponse.json({ message: "Missing groupId" }, { status: 400 });
        }

        // Find unpaid, pending orders for this group and user
        const orders = await Order.find({ 
            groupId, 
            user: userId, 
            isPaid: false, 
            status: "pending",
            paymentMethod: "online"
        });

        if (!orders.length) {
            // Might already be cancelled, paid, or COD
            return NextResponse.json({ message: "No active unpaid orders found for cancellation" }, { status: 200 });
        }

        // Restore stock for all grocery items in these orders
        for (const order of orders) {
            for (const item of order.items) {
                if (item.grocery && item.quantity) {
                    try {
                        await Grocery.updateOne(
                            { _id: item.grocery },
                            { $inc: { stock: item.quantity } }
                        );
                    } catch (err) {
                        console.error("Failed to restore stock for grocery", item.grocery, err);
                    }
                }
            }
        }

        // Mark orders as cancelled
        await Order.updateMany(
            { groupId, user: userId, isPaid: false, status: "pending", paymentMethod: "online" },
            { $set: { status: "cancelled" } }
        );

        return NextResponse.json({ 
            success: true, 
            message: "Orders cancelled and stock restored" 
        }, { status: 200 });

    } catch (error) {
        console.error("Cancel unpaid order error:", error);
        return NextResponse.json(
            { message: `Cancel order error: ${error}` },
            { status: 500 }
        );
    }
}

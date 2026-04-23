import { auth } from "@/auth";
import connectDB from "@/lib/db";
import { MAX_ACTIVE_DELIVERY_ASSIGNMENTS } from "@/lib/deliveryAssignments";
import { normalizeRole } from "@/lib/rbac";
import DeliveryAssignment from "@/models/deliveryAssignment.model";
import { NextResponse } from "next/server";

export async function GET() {
    try{
       await connectDB()
       const session = await auth()
       if (!session?.user?.id) {
        return NextResponse.json(
            {message:"Unauthenticated"},{status:401}
        )
       }
       if (normalizeRole(session.user.role) !== "deliveryboy") {
        return NextResponse.json(
            {message:"Forbidden"},{status:403}
        )
       }
       const assignments=await DeliveryAssignment.find({
         $or:[
            { brodcastedTo:session.user.id, status:"broadcasted" },
            { assignedTo:session.user.id, status:"assigned" }
         ]
       })
       .sort({ createdAt:-1 })
       .populate({
        path:"order",
        populate:[
            { path:"user", select:"name mobile image" },
            { path:"store", select:"name image storeProfile" }
        ]
       })
       .lean()
       const activeAssignmentCount = assignments.filter((assignment)=> assignment.status === "assigned").length
       return NextResponse.json(
        assignments.map((assignment)=>({
            ...assignment,
            canAccept:
              assignment.status === "assigned" ? true : activeAssignmentCount < MAX_ACTIVE_DELIVERY_ASSIGNMENTS,
        })),{status:200}
       )
    } catch (error){
        return NextResponse.json(
            {message:`get assignments error ${error}`},{status:500}
        )

    }
}

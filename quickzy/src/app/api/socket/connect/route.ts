import connectDB from "@/lib/db";
import User from "@/models/user.model";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request:NextRequest) {
    try{
        await connectDB()
        const payload = await request.json().catch(() => null)
        const userId = (payload as { userId?: unknown } | null)?.userId
        const socketId = (payload as { socketId?: unknown } | null)?.socketId

        if (typeof userId !== "string" || typeof socketId !== "string") {
            return NextResponse.json({ message: "Invalid socket identity payload" }, { status: 400 })
        }

        const user=await User.findByIdAndUpdate(userId,{
            socketId,
            isOnline:true
        },{new:true}).select("_id role socketId isOnline")
        if(!user){
             return NextResponse.json({message:"user not found"},{status:400})
        }
        return NextResponse.json({
            success:true,
            user:{
                _id:String(user._id),
                role:user.role,
                socketId:user.socketId,
                isOnline:Boolean(user.isOnline)
            }
        },{status:200})
    } catch(error){
        return NextResponse.json({success:false},{status:500})
    }
}

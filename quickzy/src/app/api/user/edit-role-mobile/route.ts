import { NextRequest , NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { auth } from "@/auth";
import User from "@/models/user.model";
import { error } from "console";
export async function POST(request:NextRequest){
    try {
        await connectDB()
        const{role,mobile}=await request.json()
        const normalizedRole =
          role === "deliveryBoy" ? "deliveryboy" : role
        if (!["admin", "user", "deliveryboy"].includes(normalizedRole)) {
            return NextResponse.json(
                {message:"Invalid role"},
                {status:400}
            )
        }
        const session=await auth()
        const user=await User.findOneAndUpdate({email:session?.user?.email},{role:normalizedRole,mobile
        })
        if(!user){
            return NextResponse.json(
                {message:"User not found!"},
                {status:400}
            )
        }
        return NextResponse.json(
                user,
                {status:200}
            ) 
    }catch(error) {
        return NextResponse.json(
                {message:`edit role and mobile error: ${error}`},
                {status:500}
            )
    }
     
}

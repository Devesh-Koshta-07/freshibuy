import { auth } from "@/auth";
import { getManageOrdersView } from "@/lib/admin/manageOrders";
import { isAdminOrAbove } from "@/lib/rbac";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request:NextRequest) {
    try{
       const session = await auth()
       if (!isAdminOrAbove(session?.user?.role)) {
            return NextResponse.json({ message: "Unauthorized access" }, { status: 403 })
       }

       const storeId = session?.user?.id
       if (!storeId) {
            return NextResponse.json({ message: "Unauthenticated" }, { status: 401 })
       }

       const orders=await getManageOrdersView(storeId)
       return NextResponse.json(
        orders,{status:200}
       )
    } catch(error){
        return NextResponse.json(
            {message:`get orders error: ${error}`},{status:500}
        )

    }
}

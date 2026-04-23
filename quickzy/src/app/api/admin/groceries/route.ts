import { NextResponse } from "next/server";

import { auth } from "@/auth";
import connectDB from "@/lib/db";
import { isAdminOrAbove } from "@/lib/rbac";
import Grocery from "@/models/grocery.model";

export async function GET() {
  try {
    await connectDB();
    const session = await auth();

    if (!isAdminOrAbove(session?.user?.role)) {
      return NextResponse.json({ message: "Unauthorized access" }, { status: 403 });
    }

    const storeId = session?.user?.id;
    if (!storeId) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
    }

    const groceries = await Grocery.find({ store: storeId })
      .sort({ createdAt: -1 })
      .select("name category price unit image imageUrls description productHighlights stock discountPercent isActive createdAt updatedAt")
      .lean();

    return NextResponse.json({ items: groceries }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ message: `get admin groceries error ${error}` }, { status: 500 });
  }
}

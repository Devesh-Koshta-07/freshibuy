import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import connectDB from "@/lib/db";
import User from "@/models/user.model";

/**
 * GET /api/user/wishlist — Get user's wishlist product IDs
 * POST /api/user/wishlist — Add product to wishlist { productId }
 * DELETE /api/user/wishlist — Remove product from wishlist { productId }
 */

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    const user = await User.findById(session.user.id).select("wishlist").lean();
    return NextResponse.json({ wishlist: user?.wishlist?.map(String) || [] });
  } catch (error) {
    console.error("[wishlist GET]", error);
    return NextResponse.json({ error: "Failed to fetch wishlist" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { productId } = await req.json();
    if (!productId) {
      return NextResponse.json({ error: "productId required" }, { status: 400 });
    }

    await connectDB();
    await User.findByIdAndUpdate(session.user.id, {
      $addToSet: { wishlist: productId },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[wishlist POST]", error);
    return NextResponse.json({ error: "Failed to add to wishlist" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { productId } = await req.json();
    if (!productId) {
      return NextResponse.json({ error: "productId required" }, { status: 400 });
    }

    await connectDB();
    await User.findByIdAndUpdate(session.user.id, {
      $pull: { wishlist: productId },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[wishlist DELETE]", error);
    return NextResponse.json({ error: "Failed to remove from wishlist" }, { status: 500 });
  }
}

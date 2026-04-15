import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import connectDB from "@/lib/db";
import { getGuestCart, clearGuestCart } from "@/lib/guestCart";
import { redisSetJSON, redisExpire } from "@/lib/redis";
import mongoose from "mongoose";

/**
 * POST /api/cart/merge
 * Body: { guestId: string }
 *
 * Merges a guest cart (Redis) into the authenticated user's cart (MongoDB).
 * Merge algorithm (PRD §4.3):
 *   1. Load guest cart from Redis
 *   2. Load user cart from MongoDB
 *   3. For each guest item:
 *      - If exists in user cart → take MAX(guestQty, userQty)
 *      - If new → add to user cart
 *   4. Write merged cart to MongoDB + Redis
 *   5. Delete guest cart key from Redis
 *   6. Return merged cart
 */
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await req.json();
    const { guestId } = body;

    if (!guestId) {
      return NextResponse.json({ error: "guestId is required" }, { status: 400 });
    }

    // 1. Load guest cart from Redis
    const guestItems = await getGuestCart(guestId);
    if (guestItems.length === 0) {
      return NextResponse.json({
        success: true,
        message: "Guest cart is empty, nothing to merge",
        merged: false,
      });
    }

    // 2. Load user cart from MongoDB
    await connectDB();
    const Cart = mongoose.models.Cart || mongoose.model("Cart", new mongoose.Schema({
      userId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
      items: [{
        productId: { type: mongoose.Schema.Types.ObjectId },
        name: String,
        qty: Number,
        price: Number,
        imageUrl: String,
        updatedAt: { type: Date, default: Date.now },
      }],
      updatedAt: { type: Date, default: Date.now },
    }));

    let userCart = await Cart.findOne({ userId: session.user.id });

    if (!userCart) {
      userCart = new Cart({
        userId: session.user.id,
        items: [],
        updatedAt: new Date(),
      });
    }

    // 3. Merge: for each guest item, MAX(guestQty, userQty) or add new
    const existingItems = new Map<string, typeof userCart.items[0]>();
    for (const item of userCart.items) {
      existingItems.set(item.productId.toString(), item);
    }

    for (const guestItem of guestItems) {
      const existing = existingItems.get(guestItem.productId);
      if (existing) {
        // Take MAX qty
        existing.qty = Math.max(existing.qty, guestItem.qty);
        existing.updatedAt = new Date();
      } else {
        // Add new item
        userCart.items.push({
          productId: guestItem.productId,
          name: guestItem.name,
          qty: guestItem.qty,
          price: guestItem.price,
          imageUrl: guestItem.imageUrl,
          updatedAt: new Date(),
        });
      }
    }

    userCart.updatedAt = new Date();

    // 4. Write merged cart to MongoDB
    await userCart.save();

    // 4b. Write-through to Redis cache
    const redisCacheKey = `cart:user:${session.user.id}`;
    const cartData = userCart.items.map((item: { productId: { toString: () => string }; name: string; qty: number; price: number; imageUrl: string }) => ({
      productId: item.productId.toString(),
      name: item.name,
      qty: item.qty,
      price: item.price,
      imageUrl: item.imageUrl,
    }));
    await redisSetJSON(redisCacheKey, cartData, 24 * 60 * 60); // 24h TTL

    // 5. Delete guest cart from Redis
    await clearGuestCart(guestId);

    // 6. Return merged cart
    return NextResponse.json({
      success: true,
      merged: true,
      guestItemsMerged: guestItems.length,
      cart: {
        items: cartData,
        itemCount: cartData.reduce((sum: number, item: { qty: number }) => sum + item.qty, 0),
        subtotal: Math.round(
          cartData.reduce((sum: number, item: { price: number; qty: number }) => sum + item.price * item.qty, 0) * 100
        ) / 100,
      },
    });
  } catch (error) {
    console.error("[CartMerge] Error:", error);
    return NextResponse.json({ error: "Failed to merge carts" }, { status: 500 });
  }
}

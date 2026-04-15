import { NextRequest, NextResponse } from "next/server";
import {
  getGuestCart,
  setGuestCartItem,
  updateGuestCartQty,
  deleteGuestCartItem,
  clearGuestCart,
  type GuestCartItem,
} from "@/lib/guestCart";

/**
 * GET /api/cart/guest?guestId=<uuid>
 * Returns the guest cart items array.
 */
export async function GET(req: NextRequest) {
  const guestId = req.nextUrl.searchParams.get("guestId");
  if (!guestId) {
    return NextResponse.json({ error: "guestId is required" }, { status: 400 });
  }

  try {
    const items = await getGuestCart(guestId);
    const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);

    return NextResponse.json({
      success: true,
      guestId,
      items,
      itemCount: items.reduce((sum, item) => sum + item.qty, 0),
      subtotal: Math.round(subtotal * 100) / 100,
    });
  } catch (error) {
    console.error("[GuestCart GET] Error:", error);
    return NextResponse.json({ error: "Failed to fetch guest cart" }, { status: 500 });
  }
}

/**
 * PUT /api/cart/guest
 * Body: { guestId, productId, name, qty, price, imageUrl }
 * Adds or updates an item in the guest cart.
 */
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const { guestId, productId, name, qty, price, imageUrl } = body;

    if (!guestId || !productId) {
      return NextResponse.json(
        { error: "guestId and productId are required" },
        { status: 400 }
      );
    }

    if (typeof qty !== "number" || qty < 1) {
      return NextResponse.json(
        { error: "qty must be a positive number" },
        { status: 400 }
      );
    }

    // Check if this is a qty-only update
    if (!name && !imageUrl) {
      const updated = await updateGuestCartQty(guestId, productId, qty);
      if (!updated) {
        return NextResponse.json(
          { error: "Item not found in guest cart" },
          { status: 404 }
        );
      }
    } else {
      const item: GuestCartItem = {
        productId,
        name: name || "",
        qty,
        price: price || 0,
        imageUrl: imageUrl || "",
        addedAt: new Date().toISOString(),
      };
      await setGuestCartItem(guestId, item);
    }

    // Return updated cart
    const items = await getGuestCart(guestId);
    const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);

    return NextResponse.json({
      success: true,
      guestId,
      items,
      itemCount: items.reduce((sum, item) => sum + item.qty, 0),
      subtotal: Math.round(subtotal * 100) / 100,
    });
  } catch (error) {
    console.error("[GuestCart PUT] Error:", error);
    return NextResponse.json({ error: "Failed to update guest cart" }, { status: 500 });
  }
}

/**
 * DELETE /api/cart/guest?guestId=<uuid>&productId=<id>
 * If productId is provided, removes that item.
 * If only guestId is provided, clears the entire cart.
 */
export async function DELETE(req: NextRequest) {
  const guestId = req.nextUrl.searchParams.get("guestId");
  const productId = req.nextUrl.searchParams.get("productId");

  if (!guestId) {
    return NextResponse.json({ error: "guestId is required" }, { status: 400 });
  }

  try {
    if (productId) {
      await deleteGuestCartItem(guestId, productId);
    } else {
      await clearGuestCart(guestId);
    }

    const items = await getGuestCart(guestId);
    const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);

    return NextResponse.json({
      success: true,
      guestId,
      items,
      itemCount: items.reduce((sum, item) => sum + item.qty, 0),
      subtotal: Math.round(subtotal * 100) / 100,
    });
  } catch (error) {
    console.error("[GuestCart DELETE] Error:", error);
    return NextResponse.json({ error: "Failed to delete from guest cart" }, { status: 500 });
  }
}

import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import connectDB from "@/lib/db";
import { emitAdminSidebarRefresh } from "@/lib/emitEventHandler";
import { PRODUCT_HIGHLIGHT_OPTIONS } from "@/lib/marketplace/constants";
import { invalidateAllProductCaches } from "@/lib/productCache";
import { isAdminOrAbove } from "@/lib/rbac";
import Grocery from "@/models/grocery.model";

const asNumber = (value: unknown) => {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : null;
};

export async function PATCH(request: NextRequest, context: { params: Promise<{ groceryId: string }> }) {
  try {
    const session = await auth();
    if (!isAdminOrAbove(session?.user?.role)) {
      return NextResponse.json({ message: "Unauthorized access" }, { status: 403 });
    }

    const storeId = session?.user?.id;
    if (!storeId) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
    }

    const { groceryId } = await context.params;
    if (!groceryId || !mongoose.Types.ObjectId.isValid(groceryId)) {
      return NextResponse.json({ message: "Invalid grocery id" }, { status: 400 });
    }

    const body = (await request.json().catch(() => null)) as
      | {
          name?: unknown;
          category?: unknown;
          price?: unknown;
          unit?: unknown;
          description?: unknown;
          productHighlights?: unknown;
          stock?: unknown;
          discountPercent?: unknown;
          isActive?: unknown;
        }
      | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json({ message: "Invalid payload" }, { status: 400 });
    }

    const update: Record<string, unknown> = {};

    if (typeof body.name === "string") {
      const trimmed = body.name.trim();
      if (!trimmed) return NextResponse.json({ message: "Name is required" }, { status: 400 });
      update.name = trimmed;
    }

    if (typeof body.category === "string") {
      const trimmed = body.category.trim();
      if (!trimmed) return NextResponse.json({ message: "Category is required" }, { status: 400 });
      update.category = trimmed;
    }

    if (typeof body.price === "string") {
      const trimmed = body.price.trim();
      if (!trimmed) return NextResponse.json({ message: "Price is required" }, { status: 400 });
      update.price = trimmed;
    }

    if (typeof body.unit === "string") {
      const trimmed = body.unit.trim();
      if (!trimmed) return NextResponse.json({ message: "Unit is required" }, { status: 400 });
      update.unit = trimmed;
    }

    if (body.description !== undefined) {
      if (typeof body.description !== "string") {
        return NextResponse.json({ message: "Invalid description" }, { status: 400 });
      }
      update.description = body.description.trim();
    }

    if (body.productHighlights !== undefined) {
      if (!Array.isArray(body.productHighlights)) {
        return NextResponse.json({ message: "Invalid product highlights" }, { status: 400 });
      }

      const highlights = body.productHighlights
        .map((value) => (typeof value === "string" ? value.trim() : ""))
        .filter(
          (value): value is (typeof PRODUCT_HIGHLIGHT_OPTIONS)[number] =>
            Boolean(value) && PRODUCT_HIGHLIGHT_OPTIONS.includes(value as (typeof PRODUCT_HIGHLIGHT_OPTIONS)[number]),
        );

      update.productHighlights = highlights;
    }

    if (body.stock !== undefined) {
      const stock = asNumber(body.stock);
      if (stock === null || stock < 0) {
        return NextResponse.json({ message: "Invalid stock" }, { status: 400 });
      }
      update.stock = Math.floor(stock);
    }

    if (body.discountPercent !== undefined) {
      const discountPercent = asNumber(body.discountPercent);
      if (discountPercent === null || discountPercent < 0 || discountPercent > 90) {
        return NextResponse.json({ message: "Invalid discount percent" }, { status: 400 });
      }
      update.discountPercent = discountPercent;
    }

    if (body.isActive !== undefined) {
      if (typeof body.isActive !== "boolean") {
        return NextResponse.json({ message: "Invalid isActive" }, { status: 400 });
      }
      update.isActive = body.isActive;
    }

    if (!Object.keys(update).length) {
      return NextResponse.json({ message: "No updates provided" }, { status: 400 });
    }

    await connectDB();

    const grocery = await Grocery.findOneAndUpdate(
      { _id: groceryId, store: storeId },
      { $set: update },
      { new: true },
    ).lean();

    if (!grocery) {
      return NextResponse.json({ message: "Grocery not found" }, { status: 404 });
    }

    await invalidateAllProductCaches(groceryId);

    await emitAdminSidebarRefresh("grocery-updated", {
      groceryId,
      storeId,
    });

    return NextResponse.json(grocery, { status: 200 });
  } catch (error) {
    return NextResponse.json({ message: `update grocery error ${error}` }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ groceryId: string }> }) {
  try {
    const session = await auth();
    if (!isAdminOrAbove(session?.user?.role)) {
      return NextResponse.json({ message: "Unauthorized access" }, { status: 403 });
    }

    const storeId = session?.user?.id;
    if (!storeId) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
    }

    const { groceryId } = await context.params;
    if (!groceryId || !mongoose.Types.ObjectId.isValid(groceryId)) {
      return NextResponse.json({ message: "Invalid grocery id" }, { status: 400 });
    }

    await connectDB();
    const grocery = await Grocery.findOneAndDelete({ _id: groceryId, store: storeId }).lean();

    if (!grocery) {
      return NextResponse.json({ message: "Grocery not found" }, { status: 404 });
    }

    await invalidateAllProductCaches(groceryId);

    await emitAdminSidebarRefresh("grocery-deleted", {
      groceryId,
      storeId,
    });

    return NextResponse.json({ message: "Deleted", groceryId }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ message: `delete grocery error ${error}` }, { status: 500 });
  }
}

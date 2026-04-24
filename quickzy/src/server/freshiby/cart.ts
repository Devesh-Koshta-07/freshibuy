import mongoose from "mongoose";

import {
  FRESHIBY_DELIVERY_FEE,
  FRESHIBY_FREE_DELIVERY_THRESHOLD,
} from "@/features/freshiby/constants";
import type {
  FreshibyCartLine,
  FreshibyCartMutationItem,
  FreshibyCartSummary,
  FreshibyCartSyncResponse,
} from "@/features/freshiby/types";
import connectDB from "@/lib/db";
import Grocery from "@/models/grocery.model";
import User from "@/models/user.model";

type CartGroceryLean = {
  _id: mongoose.Types.ObjectId;
  name: string;
  category: string;
  price: string;
  unit: string;
  image: string;
  store?: mongoose.Types.ObjectId;
  stock?: number;
  discountPercent?: number;
};

const PRODUCT_SELECT = "name category price unit image store stock discountPercent";

const parsePrice = (value: string) => {
  const numeric = Number(value.replace(/[^\d.-]/g, "").trim());
  return Number.isFinite(numeric) ? numeric : 0;
};

const formatPrice = (value: number) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);

const buildSummary = (items: FreshibyCartLine[]): FreshibyCartSummary => {
  const storeSubtotals = new Map<string, number>();
  let subtotal = 0;
  let originalSubtotal = 0;

  for (const item of items) {
    const lineOriginal = item.originalPrice * item.quantity;
    const lineSubtotal = item.price * item.quantity;

    originalSubtotal += lineOriginal;
    subtotal += lineSubtotal;

    const storeKey = item.storeId ?? "legacy";
    storeSubtotals.set(storeKey, (storeSubtotals.get(storeKey) ?? 0) + lineSubtotal);
  }

  let deliveryFee = 0;
  for (const storeSubtotal of storeSubtotals.values()) {
    if (storeSubtotal > 0 && storeSubtotal < FRESHIBY_FREE_DELIVERY_THRESHOLD) {
      deliveryFee += FRESHIBY_DELIVERY_FEE;
    }
  }

  const onlyStoreSubtotal = storeSubtotals.size === 1 ? Array.from(storeSubtotals.values())[0] ?? 0 : 0;

  return {
    uniqueItems: items.length,
    totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotal,
    originalSubtotal,
    discount: Math.max(0, originalSubtotal - subtotal),
    deliveryFee,
    total: subtotal + deliveryFee,
    storeCount: storeSubtotals.size,
    remainingForFreeDelivery: storeSubtotals.size === 1
      ? Math.max(0, FRESHIBY_FREE_DELIVERY_THRESHOLD - onlyStoreSubtotal)
      : 0,
  };
};

export const syncFreshibyCart = async (incomingItems: FreshibyCartMutationItem[]): Promise<FreshibyCartSyncResponse> => {
  const dedupedItems = new Map<string, number>();

  for (const item of incomingItems) {
    if (!item?.productId || !mongoose.Types.ObjectId.isValid(item.productId)) continue;
    const quantity = Math.max(0, Math.floor(item.quantity));
    if (!quantity) continue;
    dedupedItems.set(item.productId, quantity);
  }

  if (!dedupedItems.size) {
    return {
      items: [],
      summary: buildSummary([]),
      issues: [],
      syncedAt: new Date().toISOString(),
    };
  }

  await connectDB();

  const ids = Array.from(dedupedItems.keys()).map((id) => new mongoose.Types.ObjectId(id));
  const docs = (await Grocery.find({
    _id: { $in: ids },
    store: { $exists: true },
    $or: [{ isActive: true }, { isActive: { $exists: false } }],
  })
    .select(PRODUCT_SELECT)
    .lean()) as CartGroceryLean[];

  const storeIds = Array.from(new Set(docs.map((doc) => (doc.store ? String(doc.store) : "")).filter(Boolean)));
  const storeDocs = storeIds.length
    ? ((await User.find({ _id: { $in: storeIds } })
        .select("name storeProfile")
        .lean()) as unknown as Array<Record<string, unknown>>)
    : [];

  const storeMap = new Map<string, string>();
  for (const store of storeDocs) {
    const id = store._id ? String(store._id) : "";
    if (!id) continue;
    const profile = (store.storeProfile ?? {}) as Record<string, unknown>;
    const fallbackName = typeof store.name === "string" && store.name.trim() ? store.name : "Store";
    storeMap.set(id, typeof profile.name === "string" && profile.name.trim() ? profile.name : fallbackName);
  }

  const docById = new Map(docs.map((doc) => [String(doc._id), doc]));
  const issues: FreshibyCartSyncResponse["issues"] = [];
  const items: FreshibyCartLine[] = [];

  for (const [productId, requestedQuantity] of dedupedItems) {
    const doc = docById.get(productId);
    if (!doc) {
      issues.push({
        productId,
        name: "Unavailable item",
        code: "removed",
        message: "An item in your cart is no longer available and was removed.",
      });
      continue;
    }

    const stock = typeof doc.stock === "number" && Number.isFinite(doc.stock) ? doc.stock : 0;
    if (stock <= 0) {
      issues.push({
        productId,
        name: doc.name,
        code: "out_of_stock",
        message: `${doc.name} is currently out of stock.`,
      });
      continue;
    }

    const adjustedQuantity = Math.min(requestedQuantity, stock);
    if (adjustedQuantity !== requestedQuantity) {
      issues.push({
        productId,
        name: doc.name,
        code: "adjusted",
        message: `${doc.name} was adjusted to ${adjustedQuantity} due to stock limits.`,
      });
    }

    const originalPrice = parsePrice(doc.price);
    const discountPercent =
      typeof doc.discountPercent === "number" && Number.isFinite(doc.discountPercent) ? doc.discountPercent : 0;
    const price =
      discountPercent > 0 ? Math.max(0, Math.round(originalPrice * (1 - discountPercent / 100))) : originalPrice;
    const storeId = doc.store ? String(doc.store) : null;

    items.push({
      productId,
      name: doc.name,
      category: doc.category,
      quantity: adjustedQuantity,
      unit: doc.unit,
      image: doc.image,
      storeId,
      storeName: storeId ? storeMap.get(storeId) ?? null : null,
      stock,
      price,
      priceLabel: formatPrice(price),
      originalPrice,
      originalPriceLabel: formatPrice(originalPrice),
      discountPercent,
    });
  }

  return {
    items,
    summary: buildSummary(items),
    issues,
    syncedAt: new Date().toISOString(),
  };
};

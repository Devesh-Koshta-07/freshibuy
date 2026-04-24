import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import { auth } from "@/auth";
import { cacheGet, cacheSet } from "@/lib/cache";
import connectDB from "@/lib/db";
import { finalizeApiResponse } from "@/lib/performance/api";
import Grocery from "@/models/grocery.model";
import User from "@/models/user.model";

const DEFAULT_LIMIT = 24;
const MAX_LIMIT = 60;
const CACHE_CONTROL_HEADER = "private, max-age=60, stale-while-revalidate=300";
const ROUTE_NAME = "api-user-groceries";

type GroceriesPayload = {
  items: unknown[];
  nextCursor: string | null;
};

export async function GET(request: NextRequest) {
  const startTime = performance.now();

  try {
    const session = await auth();
    const userId = session?.user?.id;

    if (!userId) {
      return finalizeApiResponse(
        NextResponse.json({ message: "Unauthenticated" }, { status: 401 }),
        ROUTE_NAME,
        startTime,
      );
    }

    const { searchParams } = request.nextUrl;
    const rawLimit = searchParams.get("limit");
    const rawCursor = searchParams.get("cursor");
    const rawStoreId = searchParams.get("storeId");
    const rawCategory = searchParams.get("category");
    const rawSort = searchParams.get("sort");
    const parsedLimit = rawLimit ? Number(rawLimit) : DEFAULT_LIMIT;

    if (!Number.isFinite(parsedLimit)) {
      return finalizeApiResponse(
        NextResponse.json({ message: "Invalid limit" }, { status: 400 }),
        ROUTE_NAME,
        startTime,
      );
    }

    if (rawCursor && !mongoose.Types.ObjectId.isValid(rawCursor)) {
      return finalizeApiResponse(
        NextResponse.json({ message: "Invalid cursor" }, { status: 400 }),
        ROUTE_NAME,
        startTime,
      );
    }

    if (rawStoreId && !mongoose.Types.ObjectId.isValid(rawStoreId)) {
      return finalizeApiResponse(
        NextResponse.json({ message: "Invalid store id" }, { status: 400 }),
        ROUTE_NAME,
        startTime,
      );
    }

    const cacheKey = `groceries:${rawCategory || "all"}:${rawCursor || "0"}:${rawSort || "default"}:${rawLimit || DEFAULT_LIMIT}:${rawStoreId || "any"}`;
    const cached = await cacheGet<GroceriesPayload>(cacheKey);
    if (cached) {
      return finalizeApiResponse(
        NextResponse.json(cached, {
          headers: {
            "Cache-Control": CACHE_CONTROL_HEADER,
            "X-Cache": "HIT",
          },
        }),
        ROUTE_NAME,
        startTime,
      );
    }

    const limit = Math.min(MAX_LIMIT, Math.max(1, parsedLimit));

    await connectDB();

    const baseQuery: Record<string, unknown> = { store: { $exists: true }, isActive: true };
    if (rawStoreId) {
      baseQuery.store = new mongoose.Types.ObjectId(rawStoreId);
    }
    if (rawCategory) {
      baseQuery.category = rawCategory;
    }

    const sortObj: Record<string, 1 | -1> =
      rawSort === "price_asc" ? { price: 1 } : rawSort === "price_desc" ? { price: -1 } : { _id: -1 };

    const query = rawCursor
      ? { ...baseQuery, _id: { $lt: new mongoose.Types.ObjectId(rawCursor) } }
      : baseQuery;

    const docs = (await Grocery.find(query)
      .sort(sortObj)
      .limit(limit)
      .select("name category price unit image store seller stock discountPercent rating reviewCount createdAt updatedAt")
      .lean()) as Array<{
      _id: mongoose.Types.ObjectId;
      name: string;
      category: string;
      price: string;
      unit: string;
      image: string;
      store?: mongoose.Types.ObjectId;
      seller?: mongoose.Types.ObjectId;
      stock?: number;
      discountPercent?: number;
      rating?: number;
      reviewCount?: number;
      createdAt?: Date;
      updatedAt?: Date;
    }>;

    const storeIdSet = new Set<string>();
    for (const doc of docs) {
      if (!doc.store) continue;
      storeIdSet.add(String(doc.store));
    }

    const storeIds = Array.from(storeIdSet);
    const storeDocs = storeIds.length
      ? ((await User.find({ _id: { $in: storeIds } })
          .select("name image storeProfile")
          .lean()) as unknown as Array<Record<string, unknown>>)
      : [];

    const storeById = new Map<string, { name: string; logo?: string }>();
    for (const store of storeDocs) {
      const id = store._id ? String(store._id) : "";
      if (!id) continue;
      const profile = (store.storeProfile ?? {}) as Record<string, unknown>;
      const fallbackName = typeof store.name === "string" && store.name.trim() ? store.name : "Store";
      const fallbackLogo = typeof store.image === "string" ? store.image : undefined;
      storeById.set(id, {
        name: typeof profile.name === "string" && profile.name.trim() ? profile.name : fallbackName,
        logo: typeof profile.logo === "string" && profile.logo.trim() ? profile.logo : fallbackLogo,
      });
    }

    const items = docs.map((doc) => {
      const storeId = doc.store ? String(doc.store) : undefined;
      const storeInfo = storeId ? storeById.get(storeId) : undefined;
      return {
        _id: String(doc._id),
        name: doc.name,
        category: doc.category,
        price: doc.price,
        unit: doc.unit,
        image: doc.image,
        storeId,
        storeName: storeInfo?.name,
        storeLogo: storeInfo?.logo,
        isIndependentSeller: Boolean(doc.seller),
        stock: typeof doc.stock === "number" && Number.isFinite(doc.stock) ? doc.stock : 0,
        discountPercent:
          typeof doc.discountPercent === "number" && Number.isFinite(doc.discountPercent) ? doc.discountPercent : 0,
        rating: typeof doc.rating === "number" && Number.isFinite(doc.rating) ? doc.rating : 0,
        reviewCount:
          typeof doc.reviewCount === "number" && Number.isFinite(doc.reviewCount) ? doc.reviewCount : 0,
        createdAt: doc.createdAt ? doc.createdAt.toISOString() : undefined,
        updatedAt: doc.updatedAt ? doc.updatedAt.toISOString() : undefined,
      };
    });

    const nextCursor = docs.length === limit ? String(docs[docs.length - 1]._id) : null;
    const payload = { items, nextCursor };

    await cacheSet(cacheKey, payload, 60_000);

    return finalizeApiResponse(
      NextResponse.json(payload, {
        status: 200,
        headers: {
          "Cache-Control": CACHE_CONTROL_HEADER,
          "X-Cache": "MISS",
        },
      }),
      ROUTE_NAME,
      startTime,
    );
  } catch (error) {
    return finalizeApiResponse(
      NextResponse.json(
        { message: `get groceries error ${error}` },
        { status: 500 },
      ),
      ROUTE_NAME,
      startTime,
    );
  }
}

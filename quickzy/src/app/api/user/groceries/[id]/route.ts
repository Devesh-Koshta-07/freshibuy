import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import { auth } from "@/auth";
import { cacheGet, cacheSet } from "@/lib/cache";
import { getProductDetails, type ProductDetails } from "@/lib/catalog/product";
import { finalizeApiResponse } from "@/lib/performance/api";

const CACHE_CONTROL_HEADER = "private, max-age=60, stale-while-revalidate=300";
const ROUTE_NAME = "api-user-grocery-detail";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const startTime = performance.now();

  try {
    const session = await auth();
    if (!session?.user?.id) {
      return finalizeApiResponse(
        NextResponse.json({ message: "Unauthenticated" }, { status: 401 }),
        ROUTE_NAME,
        startTime,
      );
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return finalizeApiResponse(
        NextResponse.json({ message: "Invalid product ID" }, { status: 400 }),
        ROUTE_NAME,
        startTime,
      );
    }

    const cacheKey = `product-detail:${id}`;
    const cached = await cacheGet<ProductDetails>(cacheKey);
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

    const product = await getProductDetails(id);
    if (!product) {
      return finalizeApiResponse(
        NextResponse.json({ message: "Product not found" }, { status: 404 }),
        ROUTE_NAME,
        startTime,
      );
    }

    await cacheSet(cacheKey, product, 60_000);

    return finalizeApiResponse(
      NextResponse.json(product, {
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
        { message: `Error fetching product: ${error}` },
        { status: 500 }
      ),
      ROUTE_NAME,
      startTime,
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import { auth } from "@/auth";
import { cacheGet, cacheSet } from "@/lib/cache";
import connectDB from "@/lib/db";
import { finalizeApiResponse } from "@/lib/performance/api";
import Grocery from "@/models/grocery.model";

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";
const CACHE_CONTROL_HEADER = "private, max-age=60, stale-while-revalidate=300";
const ROUTE_NAME = "api-recommendations";

type RecommendationPayload = {
  recommendations: Array<{
    _id: string;
    name: string;
    category: string;
    price: string;
    unit: string;
    image: string;
    stock: number;
    discountPercent: number;
    rating: number;
    reviewCount: number;
    score: number;
    source?: string;
  }>;
  source?: string;
};

export async function GET(req: NextRequest) {
  const startTime = performance.now();

  try {
    const session = await auth();
    if (!session?.user?.id) {
      return finalizeApiResponse(
        NextResponse.json({ recommendations: [] }),
        ROUTE_NAME,
        startTime,
      );
    }

    const { searchParams } = new URL(req.url);
    const context = searchParams.get("context") || "homepage";
    const productId = searchParams.get("productId") || undefined;
    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(searchParams.get("limit") || "20", 10) || 20),
    );

    const cacheKey = `recs:${session.user.id}:${context}:${productId || "none"}:${limit}`;
    const cached = await cacheGet<RecommendationPayload>(cacheKey);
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

    const mlPayload = {
      user_id: session.user.id,
      context,
      product_id: productId,
      limit,
    };

    const mlResponse = await fetch(`${ML_SERVICE_URL}/recommend`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mlPayload),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    if (!mlResponse.ok) {
      throw new Error(`ML service returned ${mlResponse.status}`);
    }

    const data = await mlResponse.json();
    const mlRecs = Array.isArray(data.recommendations) ? data.recommendations : [];

    if (mlRecs.length === 0) {
      return finalizeApiResponse(
        NextResponse.json(
          { recommendations: [], source: data.source },
          { headers: { "Cache-Control": CACHE_CONTROL_HEADER } },
        ),
        ROUTE_NAME,
        startTime,
      );
    }

    await connectDB();

    const productIds = mlRecs
      .map((recommendation: { product_id: string }) => recommendation.product_id)
      .filter((id: string) => mongoose.Types.ObjectId.isValid(id));

    const groceries = await Grocery.find({
      _id: { $in: productIds },
      isActive: true,
    })
      .select("name category price unit image stock discountPercent rating reviewCount")
      .lean() as Array<{
      _id: mongoose.Types.ObjectId;
      name: string;
      category: string;
      price: string;
      unit: string;
      image: string;
      stock?: number;
      discountPercent?: number;
      rating?: number;
      reviewCount?: number;
    }>;

    const groceryMap = new Map<string, typeof groceries[number]>();
    for (const grocery of groceries) {
      groceryMap.set(String(grocery._id), grocery);
    }

    const recommendations = mlRecs
      .map((recommendation: { product_id: string; score?: number; final_score?: number; source?: string }) => {
        const grocery = groceryMap.get(recommendation.product_id);
        if (!grocery) return null;

        return {
          _id: String(grocery._id),
          name: grocery.name,
          category: grocery.category,
          price: grocery.price,
          unit: grocery.unit,
          image: grocery.image,
          stock: typeof grocery.stock === "number" ? grocery.stock : 0,
          discountPercent: typeof grocery.discountPercent === "number" ? grocery.discountPercent : 0,
          rating: typeof grocery.rating === "number" ? grocery.rating : 0,
          reviewCount: typeof grocery.reviewCount === "number" ? grocery.reviewCount : 0,
          score: recommendation.final_score ?? recommendation.score ?? 0,
          source: recommendation.source,
        };
      })
      .filter((value: RecommendationPayload["recommendations"][number] | null): value is RecommendationPayload["recommendations"][number] => Boolean(value));

    const payload: RecommendationPayload = {
      recommendations,
      source: data.source,
    };

    await cacheSet(cacheKey, payload, 300_000);

    return finalizeApiResponse(
      NextResponse.json(payload, {
        headers: {
          "Cache-Control": CACHE_CONTROL_HEADER,
          "X-Cache": "MISS",
        },
      }),
      ROUTE_NAME,
      startTime,
    );
  } catch (error: unknown) {
    console.error("[Recommendations API]", error);
    return finalizeApiResponse(
      NextResponse.json({ recommendations: [], source: "error" }),
      ROUTE_NAME,
      startTime,
    );
  }
}


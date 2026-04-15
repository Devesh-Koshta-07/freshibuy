import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import { getSearchResponse } from "@/lib/search/searchEngine";
import { finalizeApiResponse } from "@/lib/performance/api";

const ROUTE_NAME = "api-search";

const parseNumericParam = (value: string | null) => {
  if (value === null || value.trim() === "") return null;
  const numeric = Number.parseFloat(value);
  return Number.isFinite(numeric) ? numeric : null;
};

/**
 * GET /api/search?q=...&category=...&minPrice=...&maxPrice=...&sort=...&brand=...&page=...
 * Advanced typo-tolerant product search with ranking, personalization, and AI recommendation blending.
 */
export async function GET(req: NextRequest) {
  const startTime = performance.now();

  try {
    const session = await auth().catch(() => null);
    const { searchParams } = req.nextUrl;

    const payload = await getSearchResponse({
      q: searchParams.get("q"),
      category: searchParams.get("category"),
      brand: searchParams.get("brand"),
      minPrice: parseNumericParam(searchParams.get("minPrice")),
      maxPrice: parseNumericParam(searchParams.get("maxPrice")),
      sort: searchParams.get("sort") || "relevance",
      page: Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1),
      limit: 24,
      userId: session?.user?.id || null,
    });

    return finalizeApiResponse(NextResponse.json(payload), ROUTE_NAME, startTime);
  } catch (error) {
    console.error("[search] Error:", error);
    return finalizeApiResponse(
      NextResponse.json(
        {
          products: [],
          aiRecommendations: [],
          totalCount: 0,
          page: 1,
          totalPages: 0,
          filters: { categories: [], brands: [] },
          didYouMean: null,
          searchMeta: {
            engine: "local-index",
            personalized: false,
            typoToleranceApplied: false,
          },
        },
        { status: 500 },
      ),
      ROUTE_NAME,
      startTime,
    );
  }
}

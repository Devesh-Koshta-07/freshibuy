import { NextRequest, NextResponse } from "next/server";

import { finalizeApiResponse } from "@/lib/performance/api";
import { getSearchSuggestions } from "@/lib/search/searchEngine";

const ROUTE_NAME = "api-search-suggest";

/**
 * GET /api/search/suggest?q=...
 * Returns typo-tolerant autocomplete suggestions from the advanced ranking engine.
 */
export async function GET(req: NextRequest) {
  const startTime = performance.now();
  const q = req.nextUrl.searchParams.get("q")?.trim();

  if (!q || q.length < 1) {
    return finalizeApiResponse(NextResponse.json({ suggestions: [] }), ROUTE_NAME, startTime);
  }

  try {
    const response = await getSearchSuggestions({
      q,
      limit: 8,
    });

    return finalizeApiResponse(
      NextResponse.json({
        suggestions: response.suggestions.map((product) => ({
          id: product._id,
          name: product.name,
          image: product.image,
          price: product.price,
          unit: product.unit,
          category: product.category,
          slug: product.slug,
        })),
        didYouMean: response.didYouMean,
      }),
      ROUTE_NAME,
      startTime,
    );
  } catch (error) {
    console.error("[search/suggest] Error:", error);
    return finalizeApiResponse(
      NextResponse.json({ suggestions: [] }, { status: 500 }),
      ROUTE_NAME,
      startTime,
    );
  }
}

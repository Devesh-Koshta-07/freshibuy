import { NextRequest, NextResponse } from "next/server";

import { finalizeApiResponse } from "@/lib/performance/api";
import { getSearchSuggestions } from "@/lib/search/searchEngine";
import User from "@/models/user.model";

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
    const [response, stores] = await Promise.all([
      getSearchSuggestions({
        q,
        limit: 8,
      }),
      User.find({
        role: { $in: ["admin", "superadmin", "seller"] },
        "storeProfile.name": { $regex: new RegExp(q, "i") },
      })
        .select("storeProfile")
        .limit(3)
        .lean(),
    ]);

    const mappedStores = stores.map((s: any /* eslint-disable-line @typescript-eslint/no-explicit-any */) => ({
      id: s._id.toString(),
      name: s.storeProfile?.name || "Store",
      image: s.storeProfile?.logo || "",
      price: "",
      unit: "Store",
      category: "Stores",
      slug: `/store/${s._id.toString()}`,
      isStore: true,
    }));

    return finalizeApiResponse(
      NextResponse.json({
        suggestions: [
          ...mappedStores,
          ...response.suggestions.map((product) => ({
            id: product._id,
            name: product.name,
            image: product.image,
            price: product.price,
            unit: product.unit,
            category: product.category,
            slug: product.slug,
            isStore: false,
          })),
        ],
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

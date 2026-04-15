import { NextResponse } from "next/server";

import { getFreshibyHomepageData } from "@/server/freshiby/catalog";
import { finalizeApiResponse } from "@/lib/performance/api";

const ROUTE_NAME = "api-homepageData";
const CACHE_CONTROL_HEADER = "public, s-maxage=600, stale-while-revalidate=1200";

export const runtime = "nodejs";

export async function GET() {
  const startTime = performance.now();

  try {
    const payload = await getFreshibyHomepageData();

    return finalizeApiResponse(
      NextResponse.json(payload, {
        headers: {
          "Cache-Control": CACHE_CONTROL_HEADER,
        },
      }),
      ROUTE_NAME,
      startTime,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load homepage data";

    return finalizeApiResponse(
      NextResponse.json({ message }, { status: 500 }),
      ROUTE_NAME,
      startTime,
    );
  }
}

import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import {
  FRESHIBY_DEFAULT_CATEGORY_PAGE_SIZE,
  FRESHIBY_MAX_CATEGORY_PAGE_SIZE,
} from "@/features/freshiby/constants";
import { finalizeApiResponse } from "@/lib/performance/api";
import { getFreshibyCategoryPage } from "@/server/freshiby/catalog";

const ROUTE_NAME = "api-category";
const CACHE_CONTROL_HEADER = "public, s-maxage=300, stale-while-revalidate=600";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const startTime = performance.now();

  try {
    const { slug } = await context.params;
    const rawCursor = request.nextUrl.searchParams.get("cursor");
    const rawLimit = request.nextUrl.searchParams.get("limit");
    const parsedLimit = rawLimit ? Number(rawLimit) : FRESHIBY_DEFAULT_CATEGORY_PAGE_SIZE;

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

    const payload = await getFreshibyCategoryPage({
      slug,
      limit: Math.min(FRESHIBY_MAX_CATEGORY_PAGE_SIZE, Math.max(1, parsedLimit)),
      cursor: rawCursor,
    });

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
    const message = error instanceof Error ? error.message : "Failed to load category data";
    const status = typeof message === "string" && message.includes("Unknown category") ? 404 : 500;

    return finalizeApiResponse(
      NextResponse.json({ message }, { status }),
      ROUTE_NAME,
      startTime,
    );
  }
}

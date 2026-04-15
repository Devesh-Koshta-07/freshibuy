import { NextRequest, NextResponse } from "next/server";

import type { FreshibyCartMutationItem } from "@/features/freshiby/types";
import { finalizeApiResponse } from "@/lib/performance/api";
import { syncFreshibyCart } from "@/server/freshiby/cart";

const ROUTE_NAME = "api-cart";

export const runtime = "nodejs";

const isCartMutationItem = (value: unknown): value is FreshibyCartMutationItem => {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;

  return (
    typeof item.productId === "string" &&
    item.productId.trim().length > 0 &&
    typeof item.quantity === "number" &&
    Number.isFinite(item.quantity)
  );
};

export async function POST(request: NextRequest) {
  const startTime = performance.now();

  try {
    const payload = (await request.json()) as { items?: unknown };
    const items = Array.isArray(payload.items)
      ? payload.items.filter(isCartMutationItem).slice(0, 40)
      : [];

    const normalized = await syncFreshibyCart(items);

    return finalizeApiResponse(
      NextResponse.json(normalized, {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }),
      ROUTE_NAME,
      startTime,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to sync cart";

    return finalizeApiResponse(
      NextResponse.json({ message }, { status: 500 }),
      ROUTE_NAME,
      startTime,
    );
  }
}

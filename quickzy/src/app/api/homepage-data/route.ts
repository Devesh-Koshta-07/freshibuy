import { NextResponse } from "next/server";

import { cacheGet, cacheSet } from "@/lib/cache";
import { CATEGORY_META } from "@/lib/dashboard/categoryMeta";
import { getPublicDashboardData, type DashboardCatalogItem } from "@/lib/dashboard/catalog";
import { finalizeApiResponse } from "@/lib/performance/api";

const ROUTE_NAME = "api-homepage-data";
const CACHE_CONTROL_HEADER = "public, s-maxage=60, stale-while-revalidate=300";
const SHELF_SIZE = 12;

const parseNumericPrice = (value: string) => {
  const numeric = Number(value.replace(/[^\d.-]/g, "").trim());
  return Number.isFinite(numeric) ? numeric : Number.POSITIVE_INFINITY;
};

const getEffectivePrice = (item: DashboardCatalogItem) => {
  const basePrice = parseNumericPrice(item.price);
  if (!Number.isFinite(basePrice)) return Number.POSITIVE_INFINITY;

  const discount = item.discountPercent ?? 0;
  return discount > 0 ? Math.round(basePrice * (1 - discount / 100)) : basePrice;
};

const getNewestItems = (items: DashboardCatalogItem[]) =>
  [...items].sort((left, right) => {
    const leftTimestamp = Date.parse(right.updatedAt ?? right.createdAt ?? "");
    const rightTimestamp = Date.parse(left.updatedAt ?? left.createdAt ?? "");

    if (Number.isFinite(leftTimestamp) && Number.isFinite(rightTimestamp) && leftTimestamp !== rightTimestamp) {
      return leftTimestamp - rightTimestamp;
    }

    if (Number.isFinite(leftTimestamp)) return -1;
    if (Number.isFinite(rightTimestamp)) return 1;

    return right._id.localeCompare(left._id);
  });

const getBudgetItems = (items: DashboardCatalogItem[]) =>
  items
    .filter((item) => getEffectivePrice(item) <= 99)
    .sort((left, right) => getEffectivePrice(left) - getEffectivePrice(right));

const getSavingsItems = (items: DashboardCatalogItem[]) =>
  items
    .filter((item) => (item.discountPercent ?? 0) > 0)
    .sort((left, right) => {
      const discountDelta = (right.discountPercent ?? 0) - (left.discountPercent ?? 0);
      if (discountDelta !== 0) return discountDelta;
      return getEffectivePrice(left) - getEffectivePrice(right);
    });

export async function GET() {
  const startTime = performance.now();

  try {
    const cacheKey = "homepage-data:v1";
    const cached = await cacheGet<unknown>(cacheKey);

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

    const { items, bestSellers } = await getPublicDashboardData();
    const categories = CATEGORY_META.map((category) => {
      const categoryItems = items.filter((item) => item.category === category.name);
      return {
        slug: category.slug,
        name: category.name,
        railLabel: category.railLabel,
        title: category.title,
        itemCount: categoryItems.length,
        previewImage: categoryItems[0]?.image,
      };
    }).filter((category) => category.itemCount > 0);

    const payload = {
      stats: {
        itemCount: items.length,
        categoryCount: categories.length,
        dealCount: items.filter((item) => Number(item.discountPercent ?? 0) > 0).length,
        storeCount: new Set(items.map((item) => item.storeId ?? item.storeName ?? "").filter(Boolean)).size,
      },
      categories,
      shelves: {
        bestSellers: bestSellers.slice(0, SHELF_SIZE),
        newArrivals: getNewestItems(items).slice(0, SHELF_SIZE),
        budgetPicks: getBudgetItems(items).slice(0, SHELF_SIZE),
        savingsPicks: getSavingsItems(items).slice(0, SHELF_SIZE),
      },
    };

    await cacheSet(cacheKey, payload, 60_000);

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
  } catch (error) {
    return finalizeApiResponse(
      NextResponse.json({ message: `Error loading homepage data: ${error}` }, { status: 500 }),
      ROUTE_NAME,
      startTime,
    );
  }
}

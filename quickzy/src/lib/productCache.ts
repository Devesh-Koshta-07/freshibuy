/**
 * Product Caching Layer (PRD §4 Redis Keys)
 *
 * Implements PRD-specified cache keys for product data:
 *   - products:list:{page}:{filtersHash}  (5-min TTL)
 *   - product:{id}                         (10-min TTL)
 *   - categories:all                       (30-min TTL)
 *
 * Uses the existing tiered cache (L1 in-memory → L2 Redis → L3 MongoDB).
 */

import crypto from "crypto";

import { getCached, cacheInvalidate, cacheInvalidatePattern } from "@/lib/cache";
import connectDB from "@/lib/db";
import Grocery from "@/models/grocery.model";

// ── TTLs (seconds, as specified in PRD §4) ──

const PRODUCT_LIST_TTL = 5 * 60;      // 5 minutes
const PRODUCT_DETAIL_TTL = 10 * 60;    // 10 minutes
const CATEGORIES_TTL = 30 * 60;        // 30 minutes

// ── Key builders ──

const hashFilters = (filters: Record<string, string | number | undefined | null>): string => {
  const sorted = Object.entries(filters)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  return crypto.createHash("md5").update(sorted).digest("hex").slice(0, 12);
};

export const productListKey = (
  page: string | number,
  filters: Record<string, string | number | undefined | null>,
) => `products:list:${page}:${hashFilters(filters)}`;

export const productDetailKey = (id: string) => `product:${id}`;

export const categoriesKey = () => `categories:all`;

// ── Cached fetchers ──

/**
 * Fetch a product list page with caching.
 * The actual query logic is provided by the caller via `fetcher`.
 */
export async function getProductListCached<T>(
  page: string | number,
  filters: Record<string, string | number | undefined | null>,
  fetcher: () => Promise<T>,
): Promise<T> {
  const key = productListKey(page, filters);
  return getCached<T>(key, PRODUCT_LIST_TTL, fetcher);
}

/**
 * Fetch a single product by ID with caching.
 */
export async function getProductByIdCached<T>(
  id: string,
  fetcher: () => Promise<T>,
): Promise<T> {
  const key = productDetailKey(id);
  return getCached<T>(key, PRODUCT_DETAIL_TTL, fetcher);
}

/**
 * Fetch all categories with caching (30-min TTL).
 */
export async function getCategoriesCached<T>(
  fetcher: () => Promise<T>,
): Promise<T> {
  const key = categoriesKey();
  return getCached<T>(key, CATEGORIES_TTL, fetcher);
}

// ── Invalidation helpers ──

/**
 * Invalidate a single product's cache.
 */
export async function invalidateProductCache(id: string): Promise<void> {
  await cacheInvalidate(productDetailKey(id));
  // Also flush all list caches since the product may appear in any list
  await invalidateAllProductLists();
}

/**
 * Invalidate all product list caches (e.g. after product create/update/delete).
 */
export async function invalidateAllProductLists(): Promise<void> {
  await cacheInvalidatePattern("products:list:*");
  // Also flush the Freshiby catalog caches used by the homepage & category pages
  await cacheInvalidatePattern("freshiby:homepage:*");
  await cacheInvalidatePattern("freshiby:category:*");
  await cacheInvalidatePattern("freshiby:categories:*");
  // Also clean up the per-query groceries caches from the user groceries route
  await cacheInvalidatePattern("groceries:*");
}

/**
 * Invalidate the categories cache.
 */
export async function invalidateCategoriesCache(): Promise<void> {
  await cacheInvalidate(categoriesKey());
  await cacheInvalidatePattern("freshiby:categories:*");
}

/**
 * Full invalidation — call after any product create, update, or delete.
 * Clears product detail, list, homepage, and category caches.
 */
export async function invalidateAllProductCaches(productId?: string): Promise<void> {
  if (productId) {
    await cacheInvalidate(productDetailKey(productId));
  }
  await invalidateAllProductLists();
  await invalidateCategoriesCache();
}

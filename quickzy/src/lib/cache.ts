/**
 * Tiered cache: L1 (in-process LRU) → L2 (Redis via ioredis) → L3 (MongoDB fallback)
 *
 * Usage:
 *   import { getCached, cacheGet, cacheSet, apiCache } from '@/lib/cache'
 *
 *   // Auto-tiered fetch with fallback:
 *   const data = await getCached('products:list:page1', 300, async () => {
 *     return await db.products.find({}).limit(20).toArray();
 *   });
 *
 *   // Manual L1+L2 get/set:
 *   const cached = await cacheGet<Product[]>('products:list:page1');
 *   await cacheSet('products:list:page1', products, 300_000);
 */

import { redisGet, redisSet, redisDel, redisScanKeys } from "@/lib/redis";

// ── L1: In-process LRU Cache ──

type CacheEntry<T = unknown> = {
  value: T;
  expiresAt: number;
};

class LRUCache {
  private cache = new Map<string, CacheEntry>();
  private readonly maxSize: number;
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;

  constructor(maxSize = 2000) {
    this.maxSize = maxSize;
    if (typeof setInterval !== "undefined") {
      this.cleanupInterval = setInterval(() => this.purgeExpired(), 30_000);
      if (
        this.cleanupInterval &&
        typeof this.cleanupInterval === "object" &&
        "unref" in this.cleanupInterval
      ) {
        (this.cleanupInterval as NodeJS.Timeout).unref();
      }
    }
  }

  get<T = unknown>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }

    // Move to end (most recently used)
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry.value as T;
  }

  set<T = unknown>(key: string, value: T, ttlMs = 60_000): void {
    if (this.cache.size >= this.maxSize) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }

    this.cache.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  /** Invalidate all keys matching a prefix */
  invalidate(prefix: string): number {
    let count = 0;
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
        count++;
      }
    }
    return count;
  }

  private purgeExpired(): void {
    const now = Date.now();
    for (const [key, entry] of this.cache) {
      if (now > entry.expiresAt) {
        this.cache.delete(key);
      }
    }
  }

  get size() {
    return this.cache.size;
  }

  clear(): void {
    this.cache.clear();
  }
}

// Singleton — shared across all API routes in the same process
const globalWithCache = globalThis as typeof globalThis & { __apiCache?: LRUCache };
export const apiCache: LRUCache =
  globalWithCache.__apiCache ?? (globalWithCache.__apiCache = new LRUCache(2000));

// ── L1 + L2 helpers ──

/**
 * Get from L1 (memory) then L2 (Redis). Returns null if not found.
 */
export async function cacheGet<T = unknown>(key: string): Promise<T | null> {
  // L1: in-memory
  const memoryValue = apiCache.get<T>(key);
  if (memoryValue !== null) return memoryValue;

  // L2: Redis
  try {
    const raw = await redisGet(key);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as T;
    // Back-fill L1 with 60s TTL
    apiCache.set(key, parsed, 60_000);
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Set to both L1 (memory) and L2 (Redis).
 * @param ttlMs — TTL in milliseconds (default 60s). Redis gets seconds.
 */
export async function cacheSet<T = unknown>(
  key: string,
  value: T,
  ttlMs = 60_000
): Promise<void> {
  // L1
  apiCache.set(key, value, ttlMs);

  // L2
  try {
    const serialized = JSON.stringify(value);
    const seconds = Math.max(1, Math.ceil(ttlMs / 1000));
    await redisSet(key, serialized, seconds);
  } catch {
    // Redis write failure is non-fatal — L1 still has it
  }
}

/**
 * Delete from both L1 and L2.
 */
export async function cacheInvalidate(key: string): Promise<void> {
  apiCache.invalidate(key);
  try {
    await redisDel(key);
  } catch {
    // Non-fatal
  }
}

/**
 * Invalidate all keys matching a pattern (e.g. "products:list:*")
 * in both L1 (prefix match) and L2 (SCAN + DEL).
 */
export async function cacheInvalidatePattern(pattern: string): Promise<number> {
  // L1: prefix match
  const prefix = pattern.replace(/\*$/, "");
  let count = apiCache.invalidate(prefix);

  // L2: Redis SCAN
  try {
    const keys = await redisScanKeys(pattern);
    if (keys.length > 0) {
      await redisDel(...keys);
      count += keys.length;
    }
  } catch {
    // Non-fatal
  }

  return count;
}

// ── Unified tiered fetcher ──

/**
 * Get data from L1 → L2 → fetcher (L3/MongoDB).
 * Automatically caches the result at L1 + L2 on miss.
 *
 * @param key — Cache key
 * @param ttlSeconds — TTL in seconds for both L1 and L2
 * @param fetcher — Async function that fetches from the source of truth (MongoDB etc.)
 */
export async function getCached<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>
): Promise<T> {
  // Try L1 + L2
  const cached = await cacheGet<T>(key);
  if (cached !== null) return cached;

  // L3: fetch from source
  const fresh = await fetcher();

  // Write back to L1 + L2
  await cacheSet(key, fresh, ttlSeconds * 1000);

  return fresh;
}

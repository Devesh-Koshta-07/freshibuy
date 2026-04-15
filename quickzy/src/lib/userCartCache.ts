/**
 * User Cart Redis Cache (PRD §4 Redis Keys)
 *
 * Write-through cache for authenticated user carts:
 *   - Redis key: cart:{userId} (24h TTL)
 *   - On read: Redis first, fallback to source (MongoDB via syncFreshibyCart)
 *   - On write: update Redis after source write
 *   - On delete: clear Redis key
 */

import type { FreshibyCartSyncResponse } from "@/features/freshiby/types";
import { redisGet, redisSet, redisDel } from "@/lib/redis";

const CART_TTL_SECONDS = 24 * 60 * 60; // 24 hours

const cartKey = (userId: string) => `cart:${userId}`;

/**
 * Get a user's cached cart from Redis.
 * Returns null if not cached — caller should fall back to source.
 */
export async function getUserCartFromCache(
  userId: string,
): Promise<FreshibyCartSyncResponse | null> {
  try {
    const raw = await redisGet(cartKey(userId));
    if (!raw) return null;
    return JSON.parse(raw) as FreshibyCartSyncResponse;
  } catch {
    return null;
  }
}

/**
 * Write a user's cart to Redis (write-through).
 * Call this after every cart mutation that persists to the source of truth.
 */
export async function setUserCartCache(
  userId: string,
  cart: FreshibyCartSyncResponse,
): Promise<void> {
  try {
    await redisSet(cartKey(userId), JSON.stringify(cart), CART_TTL_SECONDS);
  } catch {
    // Redis write failure is non-fatal
  }
}

/**
 * Delete a user's cart from Redis.
 * Call this on cart clear, order completion, or logout.
 */
export async function clearUserCartCache(userId: string): Promise<void> {
  try {
    await redisDel(cartKey(userId));
  } catch {
    // Non-fatal
  }
}

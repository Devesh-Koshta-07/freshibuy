/**
 * Sliding window rate limiter (in-memory).
 * Protects APIs from abuse and thundering herd problems.
 *
 * Usage:
 *   import { checkRateLimit } from '@/lib/rateLimit'
 *   const result = checkRateLimit(ip, { maxRequests: 100, windowMs: 60_000 })
 *   if (!result.allowed) return NextResponse.json({ message: 'Too many requests' }, { status: 429 })
 */

type RateLimitEntry = {
  tokens: number;
  lastRefill: number;
};

type RateLimitConfig = {
  maxRequests: number;
  windowMs: number;
};

const store = new Map<string, RateLimitEntry>();

// Cleanup stale entries every 60s
if (typeof setInterval !== "undefined") {
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store) {
      if (now - entry.lastRefill > 300_000) {
        store.delete(key);
      }
    }
  }, 60_000);
  if (cleanup && typeof cleanup === "object" && "unref" in cleanup) {
    (cleanup as NodeJS.Timeout).unref();
  }
}

export function checkRateLimit(
  identifier: string,
  config: RateLimitConfig = { maxRequests: 100, windowMs: 60_000 },
): { allowed: boolean; remaining: number; resetMs: number } {
  const now = Date.now();
  const entry = store.get(identifier);

  if (!entry) {
    store.set(identifier, { tokens: config.maxRequests - 1, lastRefill: now });
    return { allowed: true, remaining: config.maxRequests - 1, resetMs: config.windowMs };
  }

  // Token bucket refill
  const elapsed = now - entry.lastRefill;
  const refillRate = config.maxRequests / config.windowMs;
  const tokensToAdd = elapsed * refillRate;
  entry.tokens = Math.min(config.maxRequests, entry.tokens + tokensToAdd);
  entry.lastRefill = now;

  if (entry.tokens < 1) {
    const resetMs = Math.ceil((1 - entry.tokens) / refillRate);
    return { allowed: false, remaining: 0, resetMs };
  }

  entry.tokens -= 1;
  return { allowed: true, remaining: Math.floor(entry.tokens), resetMs: config.windowMs };
}

/** Preconfigured rate limiters for different route types */
export const RATE_LIMITS = {
  /** General API reads: 120 req/min */
  read: { maxRequests: 120, windowMs: 60_000 },
  /** Writes (orders, cart): 30 req/min */
  write: { maxRequests: 30, windowMs: 60_000 },
  /** Auth endpoints: 10 req/min */
  auth: { maxRequests: 10, windowMs: 60_000 },
  /** Admin/seed: 5 req/min */
  admin: { maxRequests: 5, windowMs: 60_000 },
} as const;

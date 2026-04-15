import Redis from "ioredis";

const REDIS_URL = process.env.REDIS_URL;

if (!REDIS_URL) {
  throw new Error("Please define REDIS_URL in .env.local");
}

type RedisCache = {
  client: Redis | null;
};

const globalWithRedis = globalThis as typeof globalThis & { _redis?: RedisCache };
const cached: RedisCache = globalWithRedis._redis ?? (globalWithRedis._redis = { client: null });

function getRedisClient(): Redis {
  if (cached.client) return cached.client;

  cached.client = new Redis(REDIS_URL!, {
    maxRetriesPerRequest: 3,
    retryStrategy(times) {
      const delay = Math.min(times * 200, 2000);
      return delay;
    },
    lazyConnect: false,
  });

  cached.client.on("error", (err) => {
    console.error("[Redis] Connection error:", err.message);
  });

  cached.client.on("connect", () => {
    console.log("[Redis] Connected successfully");
  });

  return cached.client;
}

const redis = getRedisClient();

// ── Typed helpers ──

/** Get a string value */
export async function redisGet(key: string): Promise<string | null> {
  return redis.get(key);
}

/** Get and parse JSON */
export async function redisGetJSON<T>(key: string): Promise<T | null> {
  const raw = await redis.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Set a string value with optional TTL (seconds) */
export async function redisSet(key: string, value: string, ttlSeconds?: number): Promise<void> {
  if (ttlSeconds) {
    await redis.set(key, value, "EX", ttlSeconds);
  } else {
    await redis.set(key, value);
  }
}

/** Set a JSON value with optional TTL (seconds) */
export async function redisSetJSON(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
  await redisSet(key, JSON.stringify(value), ttlSeconds);
}

/** Delete one or more keys */
export async function redisDel(...keys: string[]): Promise<number> {
  return redis.del(...keys);
}

/** Hash: set multiple fields */
export async function redisHSet(key: string, data: Record<string, string>): Promise<void> {
  await redis.hset(key, data);
}

/** Hash: get all fields */
export async function redisHGetAll(key: string): Promise<Record<string, string>> {
  return redis.hgetall(key);
}

/** Hash: delete a field */
export async function redisHDel(key: string, field: string): Promise<number> {
  return redis.hdel(key, field);
}

/** Set TTL on an existing key (seconds) */
export async function redisExpire(key: string, ttlSeconds: number): Promise<void> {
  await redis.expire(key, ttlSeconds);
}

/** Increment a counter (for rate limiting) */
export async function redisIncr(key: string): Promise<number> {
  return redis.incr(key);
}

/** Check if key exists */
export async function redisExists(key: string): Promise<boolean> {
  const result = await redis.exists(key);
  return result === 1;
}

/** Scan for keys matching a pattern — use sparingly */
export async function redisScanKeys(pattern: string): Promise<string[]> {
  const keys: string[] = [];
  let cursor = "0";
  do {
    const [nextCursor, batch] = await redis.scan(cursor, "MATCH", pattern, "COUNT", 100);
    cursor = nextCursor;
    keys.push(...batch);
  } while (cursor !== "0");
  return keys;
}

export default redis;

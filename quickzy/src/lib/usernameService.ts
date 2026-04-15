/**
 * Username service with Bloom filter for fast uniqueness checks.
 * Rebuilds from MongoDB on cold start, persists to Redis.
 */

import { BloomFilter } from "./bloomFilter"
import { redisGet, redisSet } from "./redis"
import connectDB from "./db"
import User from "@/models/user.model"

const REDIS_KEY = "bloom:usernames"
const USERNAME_REGEX = /^[a-z0-9_]{3,20}$/

let bloomFilter: BloomFilter | null = null
let initPromise: Promise<void> | null = null

/** Validate username format */
export function isValidUsername(username: string): { valid: boolean; error?: string } {
  const normalized = username.toLowerCase().trim()

  if (normalized.length < 3) {
    return { valid: false, error: "Username must be at least 3 characters" }
  }
  if (normalized.length > 20) {
    return { valid: false, error: "Username must be at most 20 characters" }
  }
  if (!USERNAME_REGEX.test(normalized)) {
    return { valid: false, error: "Username can only contain lowercase letters, numbers, and underscores" }
  }

  // Reserved usernames
  const reserved = new Set([
    "admin", "root", "system", "freshiby", "support", "help",
    "moderator", "mod", "null", "undefined", "api", "www",
    "dashboard", "signin", "login", "register", "signup",
    "user", "users", "account", "settings", "profile",
  ])

  if (reserved.has(normalized)) {
    return { valid: false, error: "This username is reserved" }
  }

  return { valid: true }
}

/** Initialize the Bloom filter from Redis or MongoDB */
async function initBloomFilter(): Promise<void> {
  if (bloomFilter) return

  // Try loading from Redis first
  try {
    const savedData = await redisGet(REDIS_KEY)
    if (savedData) {
      bloomFilter = BloomFilter.deserialize(savedData)
      return
    }
  } catch {
    // Redis not available, rebuild from DB
  }

  // Rebuild from MongoDB
  bloomFilter = new BloomFilter()

  try {
    await connectDB()
    const usernames = await User.find(
      { username: { $exists: true, $ne: null } },
      { username: 1 }
    ).lean()

    for (const user of usernames) {
      if (user.username) {
        bloomFilter.add(user.username)
      }
    }

    // Persist to Redis (TTL: 24h, will auto-rebuild)
    await redisSet(REDIS_KEY, bloomFilter.serialize(), 86400)
  } catch (err) {
    console.error("[usernameService] Failed to rebuild Bloom filter:", err)
    // Continue with empty filter — will fall back to DB checks
  }
}

/** Ensure Bloom filter is initialized (singleton pattern) */
async function ensureBloomFilter(): Promise<BloomFilter> {
  if (!bloomFilter) {
    if (!initPromise) {
      initPromise = initBloomFilter()
    }
    await initPromise
    initPromise = null
  }
  return bloomFilter!
}

/** Check if a username is taken (Bloom filter + DB fallback) */
export async function isUsernameTaken(username: string): Promise<boolean> {
  const normalized = username.toLowerCase().trim()
  const filter = await ensureBloomFilter()

  // Bloom filter says definitely not taken
  if (!filter.mightContain(normalized)) {
    return false
  }

  // Bloom filter says maybe taken — verify with DB
  await connectDB()
  const existing = await User.findOne({ username: normalized }).select("_id").lean()
  return !!existing
}

/** Reserve a username (add to Bloom filter + DB) */
export async function addUsernameToBloom(username: string): Promise<void> {
  const normalized = username.toLowerCase().trim()
  const filter = await ensureBloomFilter()
  filter.add(normalized)

  // Persist updated filter to Redis
  try {
    await redisSet(REDIS_KEY, filter.serialize(), 86400)
  } catch {
    // Non-critical — will rebuild on next cold start
  }
}

/** Generate a unique username from a base name */
export async function generateUniqueUsername(baseName: string): Promise<string> {
  // Clean the base name
  let base = baseName
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 15) // Leave room for suffix

  if (base.length < 3) {
    base = "user"
  }

  // Try the base name first
  if (!(await isUsernameTaken(base))) {
    return base
  }

  // Try with random suffixes
  for (let i = 1; i <= 100; i++) {
    const candidate = `${base}_${i}`
    if (candidate.length <= 20 && !(await isUsernameTaken(candidate))) {
      return candidate
    }
  }

  // Fallback with random suffix
  const randomSuffix = Math.random().toString(36).slice(2, 6)
  return `${base}_${randomSuffix}`.slice(0, 20)
}

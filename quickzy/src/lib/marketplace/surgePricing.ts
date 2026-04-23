import connectDB from "@/lib/db"
import Order from "@/models/order.model"
import { redisGet, redisSet } from "@/lib/redis"

/**
 * FRESHIBY Dynamic Delivery Surge Pricing Engine
 *
 * Calculates delivery fee with real-time surge multiplier based on:
 *  1. Demand ratio (active orders / available delivery partners)
 *  2. Time of day (peak hours: 12-2pm, 7-9pm)
 *  3. Weather conditions (rain bonus)
 *  4. Pro user discount
 *
 * Fee Formula (PRD §4.1):
 *   base_fee     = ₹25 flat (0-2km) + ₹5/km beyond
 *   surge        = demand_ratio > 1.5 ? 1.3x : 1.0x
 *   rain_bonus   = weather === 'rain' ? 1.2x : 1.0x
 *   total_fee    = base_fee × surge × rain_bonus
 *   partner_share = total_fee × 0.70
 *   platform_cut  = total_fee × 0.30
 *   pro_bonus    = isPro ? +₹5 (from Pro pool) : ₹0
 */

// ── Constants ───────────────────────────────────────────────────────
const BASE_FEE = 25
const PER_KM_RATE = 5
const FREE_KM = 2
const PARTNER_SHARE_RATIO = 0.70
const PLATFORM_SHARE_RATIO = 0.30
const PRO_USER_BONUS = 5

// Surge thresholds
const HIGH_DEMAND_RATIO = 1.5
const HIGH_DEMAND_SURGE = 1.3
const PEAK_HOUR_SURGE = 1.15
const RAIN_SURGE = 1.2

// Max surge cap (Super Admin configurable)
const MAX_SURGE_MULTIPLIER = 2.0

// Cache key for demand ratio (refreshed every 5 min)
const DEMAND_RATIO_CACHE_KEY = "surge:demand_ratio"
const DEMAND_RATIO_TTL = 300 // 5 minutes

export interface SurgePricingInput {
  distanceKm: number
  isPro?: boolean
  isRaining?: boolean
  city?: string
}

export interface SurgePricingResult {
  baseFee: number
  distanceFee: number
  subtotal: number
  surgeMultiplier: number
  surgeReasons: string[]
  totalDeliveryFee: number
  partnerEarnings: number
  platformCut: number
  proBonus: number
  partnerTotal: number
  savings: number  // How much Pro user saves (if applicable)
}

/**
 * Calculate the current demand ratio for surge pricing.
 * Ratio = active_orders_in_delivery / available_delivery_partners
 */
async function getDemandRatio(city?: string): Promise<number> {
  // Check Redis cache first
  const cacheKey = city ? `${DEMAND_RATIO_CACHE_KEY}:${city}` : DEMAND_RATIO_CACHE_KEY
  try {
    const cached = await redisGet(cacheKey)
    if (cached) return parseFloat(cached)
  } catch {
    // Redis unavailable — calculate fresh
  }

  try {
    await connectDB()

    // Count orders currently being delivered
    const activeOrderFilter: Record<string, unknown> = {
      status: { $in: ["preparing", "packed", "out for delivery"] },
    }

    // Count available delivery partners (online)
    const { default: User } = await import("@/models/user.model")
    const partnerFilter: Record<string, unknown> = {
      role: "deliveryboy",
      isOnline: true,
    }

    const [activeOrders, availablePartners] = await Promise.all([
      Order.countDocuments(activeOrderFilter),
      User.countDocuments(partnerFilter),
    ])

    const ratio = availablePartners > 0
      ? activeOrders / availablePartners
      : activeOrders > 0 ? 3.0 : 0

    // Cache it
    try {
      await redisSet(cacheKey, String(ratio), DEMAND_RATIO_TTL)
    } catch {
      // Non-fatal
    }

    return ratio
  } catch {
    return 1.0 // Neutral ratio on error
  }
}

/**
 * Check if current hour is a peak delivery hour.
 */
function isPeakHour(now = new Date()): boolean {
  const hour = now.getHours()
  // Lunch: 12-2pm, Dinner: 7-9pm
  return (hour >= 12 && hour <= 14) || (hour >= 19 && hour <= 21)
}

/**
 * Calculate delivery fee with dynamic surge pricing.
 */
export async function calculateDeliveryFee(
  input: SurgePricingInput,
): Promise<SurgePricingResult> {
  const { distanceKm, isPro = false, isRaining = false, city } = input

  // 1. Base fee calculation
  const baseFee = BASE_FEE
  const extraKm = Math.max(0, distanceKm - FREE_KM)
  const distanceFee = Math.round(extraKm * PER_KM_RATE)
  const subtotal = baseFee + distanceFee

  // 2. Calculate surge multiplier
  let surgeMultiplier = 1.0
  const surgeReasons: string[] = []

  // a. Demand-based surge
  const demandRatio = await getDemandRatio(city)
  if (demandRatio > HIGH_DEMAND_RATIO) {
    surgeMultiplier *= HIGH_DEMAND_SURGE
    surgeReasons.push(`High demand (${demandRatio.toFixed(1)}x ratio)`)
  }

  // b. Peak hour surge
  if (isPeakHour()) {
    surgeMultiplier *= PEAK_HOUR_SURGE
    surgeReasons.push("Peak hours")
  }

  // c. Rain surge
  if (isRaining) {
    surgeMultiplier *= RAIN_SURGE
    surgeReasons.push("Rainy weather (+20%)")
  }

  // d. Cap surge
  surgeMultiplier = Math.min(surgeMultiplier, MAX_SURGE_MULTIPLIER)

  if (surgeReasons.length === 0) {
    surgeReasons.push("No surge")
  }

  // 3. Total fee
  const totalDeliveryFee = Math.round(subtotal * surgeMultiplier)

  // 4. Split
  const partnerEarnings = Math.round(totalDeliveryFee * PARTNER_SHARE_RATIO)
  const platformCut = totalDeliveryFee - partnerEarnings

  // 5. Pro user bonus
  const proBonus = isPro ? PRO_USER_BONUS : 0
  const partnerTotal = partnerEarnings + proBonus

  // 6. Pro user savings (Pro users see the base fee, not surged)
  const savings = isPro ? Math.max(0, totalDeliveryFee - subtotal) : 0

  return {
    baseFee,
    distanceFee,
    subtotal,
    surgeMultiplier: Math.round(surgeMultiplier * 100) / 100,
    surgeReasons,
    totalDeliveryFee: isPro ? subtotal : totalDeliveryFee, // Pro users bypass surge
    partnerEarnings,
    platformCut,
    proBonus,
    partnerTotal,
    savings,
  }
}

/**
 * Get current surge status for a city (for UI display).
 */
export async function getSurgeStatus(city?: string): Promise<{
  isActive: boolean
  multiplier: number
  reasons: string[]
  estimatedWaitMinutes: number
}> {
  const demandRatio = await getDemandRatio(city)
  const peak = isPeakHour()

  let multiplier = 1.0
  const reasons: string[] = []

  if (demandRatio > HIGH_DEMAND_RATIO) {
    multiplier *= HIGH_DEMAND_SURGE
    reasons.push("High demand")
  }
  if (peak) {
    multiplier *= PEAK_HOUR_SURGE
    reasons.push("Peak hours")
  }

  multiplier = Math.min(multiplier, MAX_SURGE_MULTIPLIER)

  // Estimate wait time based on demand
  const estimatedWaitMinutes = Math.round(
    15 + (demandRatio > 1 ? (demandRatio - 1) * 10 : 0),
  )

  return {
    isActive: multiplier > 1.0,
    multiplier: Math.round(multiplier * 100) / 100,
    reasons: reasons.length > 0 ? reasons : ["No surge"],
    estimatedWaitMinutes,
  }
}

import connectDB from "@/lib/db"
import SiteSetting from "@/models/siteSetting.model"

/**
 * FRESHIBY Category-Based Commission Engine
 *
 * Calculates commission rates based on:
 *  1. Product category (Grocery 10%, Health/Beauty 18%, Electronics 20%, etc.)
 *  2. Seller tier (Gold -2%, Silver -1%, New seller: base rate)
 *  3. Pre-order lock-in surcharge (+2-5%)
 *
 * Commission rates are configurable via Super Admin settings.
 * Changes take effect on the next order.
 */

// ── Default category commission rates (PRD §3.2) ────────────────────
export const DEFAULT_CATEGORY_RATES: Record<string, number> = {
  "Fruits & Vegetables": 10,
  "Dairy & Eggs": 10,
  "Rice, Flour & Grains": 10,
  "Snacks & Cookies": 12,
  "Spices & Condiments": 12,
  "Beverages & Juices": 12,
  "Personal Care": 18,
  "Household Essentials": 12,
  "Instant & Ready-to-Eat": 15,
  "Baby & Pet Care": 15,
  "Health & Beauty": 18,
  "Electronics & Accessories": 20,
  "Organic & Specialty": 15,
}

// ── Seller tier discount rates ──────────────────────────────────────
export type SellerTier = "gold" | "silver" | "new"

export const SELLER_TIER_DISCOUNTS: Record<SellerTier, number> = {
  gold: 2,    // -2% off base rate
  silver: 1,  // -1% off base rate
  new: 0,     // No discount
}

// ── Pre-order lock-in surcharge ─────────────────────────────────────
export const PREORDER_SURCHARGE_PERCENT = 3 // +3% added on top of base rate

// ── Floor commission (never below this) ─────────────────────────────
const MINIMUM_COMMISSION_PERCENT = 3

// ── Maximum commission cap ──────────────────────────────────────────
const MAXIMUM_COMMISSION_PERCENT = 30

export interface CommissionInput {
  category: string
  sellerTier?: SellerTier
  isPreorder?: boolean
  grossAmount: number
}

export interface CommissionResult {
  baseRate: number
  tierDiscount: number
  preorderSurcharge: number
  effectiveRate: number
  commissionAmount: number
  netPayout: number
  breakdown: string
}

/**
 * Load category commission rates from SiteSettings.
 * Falls back to hardcoded defaults if not set.
 */
async function loadCategoryRates(): Promise<Record<string, number>> {
  try {
    await connectDB()
    const doc = await SiteSetting.findOne({ key: "categoryCommissionRates" })
      .select("value")
      .lean() as { value?: string } | null

    if (doc?.value) {
      const parsed = JSON.parse(doc.value)
      if (typeof parsed === "object" && parsed !== null) {
        return { ...DEFAULT_CATEGORY_RATES, ...parsed }
      }
    }
  } catch {
    // Fall back to defaults
  }
  return { ...DEFAULT_CATEGORY_RATES }
}

/**
 * Save custom category commission rates to SiteSettings.
 */
export async function saveCategoryRates(
  rates: Record<string, number>,
): Promise<void> {
  await connectDB()
  // Validate all values are reasonable
  const sanitized: Record<string, number> = {}
  for (const [category, rate] of Object.entries(rates)) {
    const clamped = Math.min(MAXIMUM_COMMISSION_PERCENT, Math.max(MINIMUM_COMMISSION_PERCENT, rate))
    sanitized[category] = Math.round(clamped * 100) / 100
  }

  await SiteSetting.findOneAndUpdate(
    { key: "categoryCommissionRates" },
    { value: JSON.stringify(sanitized) },
    { upsert: true, new: true },
  )
}

/**
 * Get current category rates (merged with overrides).
 */
export async function getCategoryRates(): Promise<Record<string, number>> {
  return loadCategoryRates()
}

/**
 * Calculate commission for an order based on category + seller tier.
 */
export async function calculateCommission(
  input: CommissionInput,
): Promise<CommissionResult> {
  const rates = await loadCategoryRates()

  // 1. Base rate from category (default 10%)
  const baseRate = rates[input.category] ?? 10

  // 2. Seller tier discount
  const tier: SellerTier = input.sellerTier || "new"
  const tierDiscount = SELLER_TIER_DISCOUNTS[tier]

  // 3. Pre-order surcharge
  const preorderSurcharge = input.isPreorder ? PREORDER_SURCHARGE_PERCENT : 0

  // 4. Effective rate = base - tier discount + preorder surcharge
  const rawRate = baseRate - tierDiscount + preorderSurcharge
  const effectiveRate = Math.min(
    MAXIMUM_COMMISSION_PERCENT,
    Math.max(MINIMUM_COMMISSION_PERCENT, rawRate),
  )

  // 5. Calculate amounts
  const commissionAmount = Math.round(input.grossAmount * (effectiveRate / 100))
  const netPayout = Math.max(0, input.grossAmount - commissionAmount)

  // 6. Breakdown string for audit logs
  const parts: string[] = [`Base: ${baseRate}%`]
  if (tierDiscount > 0) parts.push(`Tier (${tier}): -${tierDiscount}%`)
  if (preorderSurcharge > 0) parts.push(`Pre-order: +${preorderSurcharge}%`)
  parts.push(`= ${effectiveRate}%`)

  return {
    baseRate,
    tierDiscount,
    preorderSurcharge,
    effectiveRate,
    commissionAmount,
    netPayout,
    breakdown: parts.join(" | "),
  }
}

/**
 * Batch calculate commission for multiple items (e.g., multi-item order).
 * Returns aggregate commission result.
 */
export async function calculateOrderCommission(
  items: Array<{
    category: string
    price: number
    quantity: number
  }>,
  sellerTier?: SellerTier,
  isPreorder?: boolean,
): Promise<CommissionResult> {
  const rates = await loadCategoryRates()
  const tier: SellerTier = sellerTier || "new"
  const tierDiscount = SELLER_TIER_DISCOUNTS[tier]
  const preorderSurcharge = isPreorder ? PREORDER_SURCHARGE_PERCENT : 0

  let totalGross = 0
  let totalCommission = 0
  const categoryBreakdowns: string[] = []

  for (const item of items) {
    const itemTotal = item.price * item.quantity
    totalGross += itemTotal

    const baseRate = rates[item.category] ?? 10
    const rawRate = baseRate - tierDiscount + preorderSurcharge
    const effectiveRate = Math.min(
      MAXIMUM_COMMISSION_PERCENT,
      Math.max(MINIMUM_COMMISSION_PERCENT, rawRate),
    )

    const itemCommission = Math.round(itemTotal * (effectiveRate / 100))
    totalCommission += itemCommission

    categoryBreakdowns.push(`${item.category}: ${effectiveRate}% on ₹${itemTotal}`)
  }

  const weightedRate = totalGross > 0 ? (totalCommission / totalGross) * 100 : 0

  return {
    baseRate: Math.round(weightedRate * 100) / 100,
    tierDiscount,
    preorderSurcharge,
    effectiveRate: Math.round(weightedRate * 100) / 100,
    commissionAmount: totalCommission,
    netPayout: Math.max(0, totalGross - totalCommission),
    breakdown: categoryBreakdowns.join(" • "),
  }
}

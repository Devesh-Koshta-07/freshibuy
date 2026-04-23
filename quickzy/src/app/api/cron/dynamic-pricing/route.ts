import { NextRequest, NextResponse } from "next/server"
import connectDB from "@/lib/db"
import Grocery from "@/models/grocery.model"
import DemandRequest from "@/models/demandRequest.model"

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://localhost:8000"

/**
 * GET /api/cron/dynamic-pricing
 *
 * 15-Minute Dynamic Pricing Sweep
 * Runs every 15 minutes (via external cron or Vercel Cron) to evaluate and
 * update product prices based on AI-computed multipliers.
 *
 * Flow:
 *  1. Fetch all active products
 *  2. Count demand signals per product category
 *  3. Send batch to ML pricing engine
 *  4. Apply multipliers (mutate price, preserve originalPrice)
 *  5. Log changes to admin audit
 *
 * Protected by CRON_SECRET header in production.
 */
export async function GET(request: NextRequest) {
  try {
    const cronSecret = request.headers.get("x-cron-secret")
    if (cronSecret !== process.env.CRON_SECRET && process.env.NODE_ENV === "production") {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 })
    }

    await connectDB()

    // Fetch active products
    const products = await Grocery.find({ isActive: true })
      .select("_id name price originalPrice stock category")
      .lean()

    if (!products.length) {
      return NextResponse.json({ message: "No active products", updated: 0 })
    }

    // Count demand signals per category
    const demandCounts = await DemandRequest.aggregate([
      { $match: { status: { $in: ["open", "partially_fulfilled"] } } },
      { $group: { _id: "$category", count: { $sum: 1 } } },
    ])

    const demandByCategory: Record<string, number> = {}
    for (const d of demandCounts) {
      if (d._id) demandByCategory[d._id] = d.count
    }

    // Build batch request for ML service
    const batchPayload = products.map((p) => {
      const priceStr = String(p.price || "0").replace(/[^0-9.]/g, "")
      const basePrice = parseFloat(priceStr) || 0
      const originalPriceStr = String(p.originalPrice || priceStr).replace(/[^0-9.]/g, "")
      const originalPrice = parseFloat(originalPriceStr) || basePrice

      return {
        product_id: String(p._id),
        base_price: originalPrice > 0 ? originalPrice : basePrice,
        stock: typeof p.stock === "number" ? p.stock : 0,
        demand_count: demandByCategory[p.category] || 0,
        category: p.category || "",
      }
    })

    // Call ML pricing engine
    const mlResponse = await fetch(`${ML_SERVICE_URL}/price/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ products: batchPayload }),
      signal: AbortSignal.timeout(30000),
    })

    if (!mlResponse.ok) {
      throw new Error(`ML pricing service returned ${mlResponse.status}`)
    }

    const data = await mlResponse.json()
    const prices = data.prices || []

    // Apply price adjustments
    let updated = 0
    let unchanged = 0

    for (const result of prices) {
      if (!result.product_id || result.multiplier === 1.0) {
        unchanged++
        continue
      }

      const adjustedPrice = String(result.adjusted_price)

      // Only update if price actually changed
      const existingProduct = products.find(
        (p) => String(p._id) === result.product_id,
      )
      if (!existingProduct) continue

      const currentPrice = String(existingProduct.price)
      if (currentPrice === adjustedPrice) {
        unchanged++
        continue
      }

      // Preserve originalPrice if not set
      const updateFields: Record<string, unknown> = {
        price: adjustedPrice,
      }
      if (!existingProduct.originalPrice) {
        updateFields.originalPrice = currentPrice
      }

      await Grocery.updateOne(
        { _id: result.product_id },
        { $set: updateFields },
      )

      updated++
    }

    console.log(
      `[dynamic-pricing] Updated: ${updated}, Unchanged: ${unchanged}, Total: ${products.length}`,
    )

    return NextResponse.json({
      message: "Dynamic pricing sweep complete",
      updated,
      unchanged,
      total: products.length,
      runAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error("[cron/dynamic-pricing] Error:", error)
    return NextResponse.json(
      { message: `Pricing error: ${error}` },
      { status: 500 },
    )
  }
}

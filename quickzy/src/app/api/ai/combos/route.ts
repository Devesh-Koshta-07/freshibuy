import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import connectDB from "@/lib/db"
import Grocery from "@/models/grocery.model"
import mongoose from "mongoose"

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://localhost:8000"

/**
 * GET /api/ai/combos?productId=xxx
 *
 * Get FBT combo deal for an anchor product.
 * Returns combo items with occasion framing and calculated discount.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const productId = searchParams.get("productId")

    if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
      return NextResponse.json({ combo_items: [], error: "Invalid productId" })
    }

    const mlResponse = await fetch(
      `${ML_SERVICE_URL}/combos?product_id=${productId}&max_items=4`,
      { signal: AbortSignal.timeout(8000) },
    )

    if (!mlResponse.ok) {
      throw new Error(`ML service ${mlResponse.status}`)
    }

    const data = await mlResponse.json()

    // Hydrate combo items with full product data from DB
    if (data.combo_items?.length) {
      await connectDB()
      const ids = data.combo_items
        .map((item: { product_id: string }) => item.product_id)
        .filter((id: string) => mongoose.Types.ObjectId.isValid(id))

      const groceries = await Grocery.find({ _id: { $in: ids }, isActive: true })
        .select("name price unit image stock discountPercent category slug rating")
        .lean()

      const groceryMap = new Map<string, Record<string, unknown>>()
      for (const g of groceries) {
        groceryMap.set(String(g._id), g)
      }

      data.combo_items = data.combo_items
        .map((item: { product_id: string; fbt_score: number }) => {
          const full = groceryMap.get(item.product_id)
          if (!full) return null
          return { ...full, _id: item.product_id, fbt_score: item.fbt_score }
        })
        .filter(Boolean)
    }

    return NextResponse.json(data)
  } catch (error) {
    console.error("[ai/combos] Error:", error)
    return NextResponse.json({ combo_items: [], error: String(error) })
  }
}

/**
 * POST /api/ai/combos/cart
 *
 * "Complete Your Cart" suggestions — FBT items not in cart.
 * Body: { cart_product_ids: string[] }
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ suggestions: [] })
    }

    const body = await request.json().catch(() => ({}))
    const cartIds = body.cart_product_ids || []

    if (!cartIds.length) {
      return NextResponse.json({ suggestions: [] })
    }

    const mlResponse = await fetch(`${ML_SERVICE_URL}/combos/cart-suggestions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cart_product_ids: cartIds, limit: 6 }),
      signal: AbortSignal.timeout(8000),
    })

    if (!mlResponse.ok) {
      return NextResponse.json({ suggestions: [] })
    }

    const data = await mlResponse.json()

    // Hydrate with full product data
    if (data.suggestions?.length) {
      await connectDB()
      const ids = data.suggestions
        .map((s: { product_id: string }) => s.product_id)
        .filter((id: string) => mongoose.Types.ObjectId.isValid(id))

      const groceries = await Grocery.find({ _id: { $in: ids }, isActive: true })
        .select("name price unit image stock discountPercent category slug rating")
        .lean()

      const groceryMap = new Map<string, Record<string, unknown>>()
      for (const g of groceries) {
        groceryMap.set(String(g._id), g)
      }

      data.suggestions = data.suggestions
        .map((s: { product_id: string; relevance_score: number }) => {
          const full = groceryMap.get(s.product_id)
          if (!full) return null
          return { ...full, _id: s.product_id, relevance_score: s.relevance_score }
        })
        .filter(Boolean)
    }

    return NextResponse.json(data)
  } catch (error) {
    console.error("[ai/combos/cart] Error:", error)
    return NextResponse.json({ suggestions: [] })
  }
}

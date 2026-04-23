import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { cacheGet, cacheSet } from "@/lib/cache"

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://localhost:8000"

/**
 * POST /api/ai/page-layout
 *
 * Generates a completely personalized page layout for the current user.
 * Each user gets different aisles, titles, products, and ordering on every visit.
 *
 * Body: { page?: "dashboard"|"for_you"|"search"|"cart", cart_items?: string[], city?: string }
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ aisles: [], error: "Unauthenticated" })
    }

    const body = await request.json().catch(() => ({}))
    const page = body.page || "dashboard"
    const cartItems = body.cart_items || []
    const city = body.city || ""

    // Short cache: 2 minutes per user+page combo (layout changes frequently)
    const cacheKey = `layout:${session.user.id}:${page}:${cartItems.length}`
    const cached = await cacheGet<Record<string, unknown>>(cacheKey)
    if (cached) {
      return NextResponse.json({ ...cached, _cache: "HIT" })
    }

    const mlResponse = await fetch(`${ML_SERVICE_URL}/generate-page-layout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: session.user.id,
        page,
        cart_items: cartItems,
        city,
      }),
      signal: AbortSignal.timeout(15000),
    })

    if (!mlResponse.ok) {
      throw new Error(`ML service returned ${mlResponse.status}`)
    }

    const data = await mlResponse.json()

    await cacheSet(cacheKey, data, 120) // 2 min

    return NextResponse.json(data)
  } catch (error) {
    console.error("[ai/page-layout] Error:", error)
    return NextResponse.json(
      { aisles: [], error: String(error) },
      { status: 500 },
    )
  }
}

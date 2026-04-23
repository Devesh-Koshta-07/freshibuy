import { auth } from "@/auth"
import { isSuperAdmin } from "@/lib/rbac"
import { NextRequest, NextResponse } from "next/server"

const ML_URL = process.env.ML_SERVICE_URL || "http://localhost:8000"

/**
 * GET /api/superadmin/b2b/demand-signals
 * Proxy to ML service B2B demand intelligence endpoints.
 * Only accessible by SuperAdmin.
 *
 * Query params forwarded: city, category, days, limit, endpoint
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: "SuperAdmin access required." }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const endpoint = searchParams.get("endpoint") || "demand-signals"

    const allowedEndpoints = ["demand-signals", "category-heatmap", "product-velocity"]
    if (!allowedEndpoints.includes(endpoint)) {
      return NextResponse.json({ message: "Invalid endpoint." }, { status: 400 })
    }

    // Forward query params to ML service
    const params = new URLSearchParams()
    for (const [key, value] of searchParams.entries()) {
      if (key !== "endpoint") params.set(key, value)
    }

    const mlRes = await fetch(`${ML_URL}/b2b/${endpoint}?${params.toString()}`, {
      headers: { "Content-Type": "application/json" },
    })
    const data = await mlRes.json()

    return NextResponse.json(data)
  } catch (error) {
    console.error("[b2b/demand-signals] GET error:", error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}

import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isModeratorOrAbove } from "@/lib/rbac"
import ProductListingRequest from "@/models/productListingRequest.model"
import { NextRequest, NextResponse } from "next/server"

/**
 * GET /api/listing-request/queue
 * Moderator review queue — pending listings sorted by oldest first.
 * Escalation flag if pending > 24h.
 */
export async function GET(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id || !isModeratorOrAbove(session.user.role)) {
      return NextResponse.json({ message: "Moderator access required." }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const status = searchParams.get("status") || "pending"
    const page = Math.max(1, Number(searchParams.get("page")) || 1)
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit")) || 20))
    const skip = (page - 1) * limit

    const filter: Record<string, unknown> = {}
    if (["pending", "approved", "rejected", "revision"].includes(status)) {
      filter.status = status
    }

    const [items, total] = await Promise.all([
      ProductListingRequest.find(filter)
        .sort({ submittedAt: 1 }) // oldest first
        .skip(skip)
        .limit(limit)
        .populate("admin", "name email storeName image")
        .populate("reviewedBy", "name email")
        .lean(),
      ProductListingRequest.countDocuments(filter),
    ])

    // Add escalation flag for items pending > 24 hours
    const now = Date.now()
    const twentyFourHours = 24 * 60 * 60 * 1000
    const enriched = items.map((item) => ({
      ...item,
      isEscalated: item.status === "pending" && now - new Date(item.submittedAt).getTime() > twentyFourHours,
    }))

    return NextResponse.json({
      items: enriched,
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  } catch (error) {
    console.error("[listing-request/queue] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching review queue: ${error}` },
      { status: 500 },
    )
  }
}

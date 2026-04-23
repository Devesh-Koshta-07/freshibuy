import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isSuperAdmin } from "@/lib/rbac"
import DemandRequest from "@/models/demandRequest.model"
import GroupBuy from "@/models/groupBuy.model"
import { NextRequest, NextResponse } from "next/server"

/**
 * POST /api/demand/group-buy
 * Create a group buy event from a high-demand request.
 * Auto-triggered when upvotes ≥ 50, or manually by SuperAdmin.
 *
 * GET /api/demand/group-buy
 * List active/recent group buy events.
 */

export async function POST(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 })
    }

    const body = await request.json()
    const { demandRequestId, targetQuantity, originalPrice, groupPrice, durationHours } = body

    if (!demandRequestId || !originalPrice || !groupPrice) {
      return NextResponse.json(
        { message: "demandRequestId, originalPrice, and groupPrice are required." },
        { status: 400 },
      )
    }

    const demandReq = await DemandRequest.findById(demandRequestId)
    if (!demandReq) {
      return NextResponse.json({ message: "Demand request not found." }, { status: 404 })
    }

    // Only superadmin can manually create, or system auto-triggers when upvotes ≥ 50
    const autoTriggered = !isSuperAdmin(session.user.role)
    if (!autoTriggered && !isSuperAdmin(session.user.role)) {
      // Regular users can't manually create group buys
      if (demandReq.upvoteCount < 50) {
        return NextResponse.json(
          { message: "Demand request needs 50+ upvotes for group buy." },
          { status: 403 },
        )
      }
    }

    // Check for existing active group buy
    const existingActive = await GroupBuy.findOne({
      demandRequest: demandRequestId,
      status: { $in: ["pending", "active"] },
    })
    if (existingActive) {
      return NextResponse.json(
        { message: "An active group buy already exists for this demand.", groupBuy: existingActive },
        { status: 409 },
      )
    }

    const discount = Math.min(80, Math.max(0, Math.round(((originalPrice - groupPrice) / originalPrice) * 100)))
    const hours = Math.min(168, Math.max(6, durationHours || 48))
    const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000)

    const groupBuy = await GroupBuy.create({
      demandRequest: demandRequestId,
      productName: demandReq.productName,
      category: demandReq.category,
      city: demandReq.city,
      targetQuantity: targetQuantity || 50,
      currentQuantity: 0,
      participants: [],
      offers: [],
      originalPrice,
      groupPrice,
      discountPercent: discount,
      status: "active",
      expiresAt,
      createdBy: session.user.id,
      autoTriggered,
    })

    return NextResponse.json(
      { message: "Group buy created!", groupBuy },
      { status: 201 },
    )
  } catch (error) {
    console.error("[demand/group-buy] POST error:", error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    await connectDB()
    const { searchParams } = new URL(request.url)
    const city = searchParams.get("city")
    const status = searchParams.get("status") || "active"
    const page = Math.max(1, Number(searchParams.get("page")) || 1)
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit")) || 12))

    const filter: Record<string, unknown> = {}
    if (status && ["pending", "active", "fulfilled", "expired"].includes(status)) {
      filter.status = status
    }
    if (city) filter.city = city

    const [groupBuys, total] = await Promise.all([
      GroupBuy.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("demandRequest", "productName category city upvoteCount photoUrl")
        .lean(),
      GroupBuy.countDocuments(filter),
    ])

    return NextResponse.json({
      items: groupBuys,
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  } catch (error) {
    console.error("[demand/group-buy] GET error:", error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}

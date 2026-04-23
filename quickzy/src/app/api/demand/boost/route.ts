import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isAdminOrAbove } from "@/lib/rbac"
import { validate, createBoostSchema } from "@/lib/validators/schemas"
import DemandBoost from "@/models/demandBoost.model"
import DemandRequest from "@/models/demandRequest.model"
import mongoose from "mongoose"
import { NextRequest, NextResponse } from "next/server"

/**
 * POST /api/demand/boost
 * Store owner creates a demand boost campaign.
 * Pins their store's listing at the top of demand feed for a category/city.
 *
 * GET /api/demand/boost
 * Get the store owner's active/past boosts.
 */

export async function POST(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()
    if (!session?.user?.id || !isAdminOrAbove(session.user.role)) {
      return NextResponse.json({ message: "Store owner access required." }, { status: 403 })
    }

    const body = await request.json()
    const parsed = validate(createBoostSchema, body)
    if (!parsed.success) return parsed.response

    const { demandRequestId, dailyBudget, durationDays } = parsed.data
    const budget = dailyBudget
    const duration = durationDays

    // Verify demand request exists
    const demandReq = await DemandRequest.findById(demandRequestId)
    if (!demandReq) {
      return NextResponse.json({ message: "Demand request not found." }, { status: 404 })
    }

    // Check for existing active boost
    const existingActive = await DemandBoost.findOne({
      store: session.user.id,
      demandRequest: demandRequestId,
      status: "active",
    })
    if (existingActive) {
      return NextResponse.json(
        { message: "You already have an active boost for this demand request." },
        { status: 409 },
      )
    }

    const startDate = new Date()
    const endDate = new Date(startDate.getTime() + duration * 24 * 60 * 60 * 1000)
    const totalBudget = budget * duration

    const boost = await DemandBoost.create({
      store: session.user.id,
      demandRequest: demandRequestId,
      dailyBudget: budget,
      totalBudget,
      spent: 0,
      durationDays: duration,
      startDate,
      endDate,
      status: "active",
      targetCategory: demandReq.category,
      targetCity: demandReq.city,
    })

    return NextResponse.json(
      {
        message: "Boost campaign created successfully.",
        boost: {
          _id: boost._id,
          dailyBudget: budget,
          totalBudget,
          durationDays: duration,
          startDate,
          endDate,
          status: "active",
        },
      },
      { status: 201 },
    )
  } catch (error) {
    console.error("[demand/boost] POST error:", error)
    return NextResponse.json(
      { message: `Error creating boost: ${error}` },
      { status: 500 },
    )
  }
}

export async function GET(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()
    if (!session?.user?.id || !isAdminOrAbove(session.user.role)) {
      return NextResponse.json({ message: "Store owner access required." }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const status = searchParams.get("status")
    const page = Math.max(1, Number(searchParams.get("page")) || 1)
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit")) || 10))

    const filter: Record<string, unknown> = { store: session.user.id }
    if (status && ["active", "paused", "completed", "exhausted"].includes(status)) {
      filter.status = status
    }

    const [boosts, total] = await Promise.all([
      DemandBoost.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("demandRequest", "productName category city upvoteCount")
        .lean(),
      DemandBoost.countDocuments(filter),
    ])

    return NextResponse.json({
      items: boosts,
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  } catch (error) {
    console.error("[demand/boost] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching boosts: ${error}` },
      { status: 500 },
    )
  }
}

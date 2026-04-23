import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isAdminOrAbove } from "@/lib/rbac"
import { validate, boostActionSchema } from "@/lib/validators/schemas"
import DemandBoost from "@/models/demandBoost.model"
import mongoose from "mongoose"
import { NextRequest, NextResponse } from "next/server"

/**
 * PUT /api/demand/boost/[boostId]
 * Pause or resume a boost campaign.
 * Body: { action: "pause" | "resume" }
 *
 * DELETE /api/demand/boost/[boostId]
 * Cancel a boost campaign.
 */

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ boostId: string }> },
) {
  try {
    const { boostId } = await params

    if (!boostId || !mongoose.Types.ObjectId.isValid(boostId)) {
      return NextResponse.json({ message: "Invalid boost ID." }, { status: 400 })
    }

    await connectDB()
    const session = await auth()
    if (!session?.user?.id || !isAdminOrAbove(session.user.role)) {
      return NextResponse.json({ message: "Store owner access required." }, { status: 403 })
    }

    const body = await request.json()
    const parsed = validate(boostActionSchema, body)
    if (!parsed.success) return parsed.response
    const { action } = parsed.data

    const boost = await DemandBoost.findOne({ _id: boostId, store: session.user.id })
    if (!boost) {
      return NextResponse.json({ message: "Boost not found." }, { status: 404 })
    }

    if (action === "pause" && boost.status === "active") {
      boost.status = "paused"
      await boost.save()
      return NextResponse.json({ message: "Boost paused.", status: boost.status })
    }

    if (action === "resume" && boost.status === "paused") {
      // Check if budget not exhausted and end date not passed
      if (boost.spent >= boost.totalBudget) {
        return NextResponse.json({ message: "Budget exhausted. Cannot resume." }, { status: 400 })
      }
      if (new Date() > boost.endDate) {
        return NextResponse.json({ message: "Campaign has ended. Cannot resume." }, { status: 400 })
      }
      boost.status = "active"
      await boost.save()
      return NextResponse.json({ message: "Boost resumed.", status: boost.status })
    }

    return NextResponse.json({ message: `Invalid action '${action}' for status '${boost.status}'.` }, { status: 400 })
  } catch (error) {
    console.error("[demand/boost/[id]] PUT error:", error)
    return NextResponse.json({ message: `Error updating boost: ${error}` }, { status: 500 })
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ boostId: string }> },
) {
  try {
    const { boostId } = await params

    if (!boostId || !mongoose.Types.ObjectId.isValid(boostId)) {
      return NextResponse.json({ message: "Invalid boost ID." }, { status: 400 })
    }

    await connectDB()
    const session = await auth()
    if (!session?.user?.id || !isAdminOrAbove(session.user.role)) {
      return NextResponse.json({ message: "Store owner access required." }, { status: 403 })
    }

    const boost = await DemandBoost.findOne({ _id: boostId, store: session.user.id })
    if (!boost) {
      return NextResponse.json({ message: "Boost not found." }, { status: 404 })
    }

    if (boost.status === "completed" || boost.status === "exhausted") {
      return NextResponse.json({ message: "Cannot cancel a completed/exhausted boost." }, { status: 400 })
    }

    boost.status = "completed"
    await boost.save()

    return NextResponse.json({ message: "Boost cancelled." })
  } catch (error) {
    console.error("[demand/boost/[id]] DELETE error:", error)
    return NextResponse.json({ message: `Error cancelling boost: ${error}` }, { status: 500 })
  }
}

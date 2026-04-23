import { createHash } from "crypto"

import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { hasRole, ROLES, type Role } from "@/lib/rbac"
import { checkRateLimit } from "@/lib/rateLimit"
import DemandRequest from "@/models/demandRequest.model"
import DemandUpvote from "@/models/demandUpvote.model"
import mongoose from "mongoose"
import { NextRequest, NextResponse } from "next/server"

const ALLOWED: readonly Role[] = [ROLES.USER, ROLES.ADMIN, ROLES.MODERATOR, ROLES.SUPERADMIN]

/**
 * POST /api/demand/upvote/[requestId]
 * Toggle upvote/downvote on a demand request.
 * Body: { value: 1 | -1 }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ requestId: string }> },
) {
  try {
    const { requestId } = await params

    if (!requestId || !mongoose.Types.ObjectId.isValid(requestId)) {
      return NextResponse.json({ message: "Invalid request ID" }, { status: 400 })
    }

    await connectDB()
    const session = await auth()
    if (!session?.user?.id || !hasRole(session.user.role, ALLOWED)) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 403 })
    }

    const body = await request.json().catch(() => ({}))
    const requestedValue = body?.value === -1 ? -1 : 1

    const rl = checkRateLimit(`demand-vote:${session.user.id}`, {
      maxRequests: 50,
      windowMs: 60 * 60 * 1000,
    })
    if (!rl.allowed) {
      return NextResponse.json(
        { message: "Vote rate limit exceeded. Max 50/hour.", resetMs: rl.resetMs },
        { status: 429 },
      )
    }

    const demandReq = await DemandRequest.findById(requestId).select("status upvoteCount downvoteCount")
    if (!demandReq) {
      return NextResponse.json({ message: "Demand request not found" }, { status: 404 })
    }

    const forwarded = request.headers.get("x-forwarded-for")
    const ip = forwarded?.split(",")[0]?.trim() || "unknown"
    const ipHash = createHash("sha256").update(ip).digest("hex").slice(0, 32)

    const existingVote = await DemandUpvote.findOne({
      request: requestId,
      user: session.user.id,
    })

    let voteValue = 0
    if (existingVote) {
      if (Number(existingVote.value) === requestedValue) {
        await DemandUpvote.deleteOne({ _id: existingVote._id })
        if (requestedValue === 1) demandReq.upvoteCount = Math.max(0, demandReq.upvoteCount - 1)
        else demandReq.downvoteCount = Math.max(0, demandReq.downvoteCount - 1)
      } else {
        existingVote.value = requestedValue
        existingVote.ipHash = ipHash
        await existingVote.save()

        if (requestedValue === 1) {
          demandReq.upvoteCount += 1
          demandReq.downvoteCount = Math.max(0, demandReq.downvoteCount - 1)
        } else {
          demandReq.downvoteCount += 1
          demandReq.upvoteCount = Math.max(0, demandReq.upvoteCount - 1)
        }
        voteValue = requestedValue
      }
    } else {
      await DemandUpvote.create({
        request: requestId,
        user: session.user.id,
        value: requestedValue,
        ipHash,
      })

      if (requestedValue === 1) demandReq.upvoteCount += 1
      else demandReq.downvoteCount += 1
      voteValue = requestedValue
    }

    if (demandReq.status !== "fulfilled") {
      if (demandReq.upvoteCount >= 50) demandReq.status = "high_demand"
      else if (demandReq.upvoteCount >= 25) demandReq.status = "trending"
      else demandReq.status = "open"
    }

    await demandReq.save()

    return NextResponse.json({
      message:
        voteValue === 0 ? "Vote removed" : voteValue === 1 ? "Upvoted" : "Downvoted",
      voteValue,
      upvoteCount: Number(demandReq.upvoteCount ?? 0),
      downvoteCount: Number(demandReq.downvoteCount ?? 0),
      score: Number(demandReq.upvoteCount ?? 0) - Number(demandReq.downvoteCount ?? 0),
      status: demandReq.status,
    })
  } catch (error) {
    console.error("[demand/upvote] POST error:", error)
    return NextResponse.json(
      { message: `Error toggling vote: ${error}` },
      { status: 500 },
    )
  }
}

import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { hasRole, ROLES, type Role } from "@/lib/rbac"
import { checkRateLimit } from "@/lib/rateLimit"
import { validate, demandCommentSchema } from "@/lib/validators/schemas"
import DemandRequest from "@/models/demandRequest.model"
import mongoose from "mongoose"
import { NextRequest, NextResponse } from "next/server"

/**
 * POST /api/demand/comment/[requestId]
 * Add a threaded comment to a demand request.
 * Rate limit: 20 comments/hour per user.
 *
 * GET /api/demand/comment/[requestId]
 * Get comments for a demand request (paginated).
 */

const ALLOWED: readonly Role[] = [ROLES.USER, ROLES.ADMIN, ROLES.MODERATOR, ROLES.SUPERADMIN]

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

    // Rate limit: 20 comments/hour
    const rl = checkRateLimit(`demand-comment:${session.user.id}`, {
      maxRequests: 20,
      windowMs: 60 * 60 * 1000,
    })
    if (!rl.allowed) {
      return NextResponse.json(
        { message: "Comment rate limit exceeded. Max 20/hour.", resetMs: rl.resetMs },
        { status: 429 },
      )
    }

    const body = await request.json()
    const parsed = validate(demandCommentSchema, body)
    if (!parsed.success) return parsed.response

    const { text, parentId } = parsed.data

    // Verify demand request exists
    const demandReq = await DemandRequest.findById(requestId)
    if (!demandReq) {
      return NextResponse.json({ message: "Demand request not found" }, { status: 404 })
    }

    // Store comment as a sub-document approach using a separate lightweight structure
    // Since we're using the demandRequest model, we embed comments via a push operation
    // For simplicity and matching the existing codebase pattern, we store comments
    // directly in the DemandRequest document as a comments array
    const comment = {
      _id: new mongoose.Types.ObjectId(),
      user: new mongoose.Types.ObjectId(session.user.id),
      text: text.trim().slice(0, 500),
      parentId: parentId ? new mongoose.Types.ObjectId(parentId) : undefined,
      createdAt: new Date(),
    }

    await DemandRequest.updateOne(
      { _id: requestId },
      {
        $push: { comments: comment },
        $inc: { commentCount: 1 },
      },
    )

    return NextResponse.json(
      {
        message: "Comment added.",
        comment: {
          ...comment,
          userName: session.user.name,
          userImage: session.user.image,
        },
      },
      { status: 201 },
    )
  } catch (error) {
    console.error("[demand/comment] POST error:", error)
    return NextResponse.json(
      { message: `Error adding comment: ${error}` },
      { status: 500 },
    )
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ requestId: string }> },
) {
  try {
    const { requestId } = await params

    if (!requestId || !mongoose.Types.ObjectId.isValid(requestId)) {
      return NextResponse.json({ message: "Invalid request ID" }, { status: 400 })
    }

    await connectDB()

    const { searchParams } = new URL(request.url)
    const page = Math.max(1, Number(searchParams.get("page")) || 1)
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit")) || 20))

    const demandReq = await DemandRequest.findById(requestId)
      .select("comments commentCount")
      .populate("comments.user", "name username image")
      .lean()

    if (!demandReq) {
      return NextResponse.json({ message: "Demand request not found" }, { status: 404 })
    }

    const comments = (demandReq as any /* eslint-disable-line @typescript-eslint/no-explicit-any */).comments || []
    // Sort newest first, paginate
    const sorted = [...comments].sort(
      (a: any /* eslint-disable-line @typescript-eslint/no-explicit-any */, b: any /* eslint-disable-line @typescript-eslint/no-explicit-any */) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    const start = (page - 1) * limit
    const paginated = sorted.slice(start, start + limit)

    return NextResponse.json({
      comments: paginated,
      total: comments.length,
      page,
      pages: Math.ceil(comments.length / limit),
    })
  } catch (error) {
    console.error("[demand/comment] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching comments: ${error}` },
      { status: 500 },
    )
  }
}

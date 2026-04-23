import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isSuperAdmin } from "@/lib/rbac"
import AdminAuditLog from "@/models/adminAuditLog.model"
import User from "@/models/user.model"
import mongoose from "mongoose"
import { NextRequest, NextResponse } from "next/server"

/**
 * GET /api/superadmin/stores
 * List all stores with basic seller governance data.
 */
export async function GET(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: "Super Admin access required." }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const page = Math.max(1, Number(searchParams.get("page")) || 1)
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit")) || 20))
    const search = searchParams.get("search")?.trim()
    const skip = (page - 1) * limit

    const filter: Record<string, unknown> = { role: "admin" }
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { "storeProfile.name": { $regex: search, $options: "i" } },
        { "storeProfile.address": { $regex: search, $options: "i" } },
      ]
    }

    const [stores, total] = await Promise.all([
      User.find(filter)
        .select("name email image storeProfile sellerStatus createdAt")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ])

    return NextResponse.json({
      items: stores,
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  } catch (error) {
    console.error("[superadmin/stores] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching stores: ${error}` },
      { status: 500 },
    )
  }
}

/**
 * PUT /api/superadmin/stores
 * Update store status (activate/suspend/ban).
 */
export async function PUT(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: "Super Admin access required." }, { status: 403 })
    }

    const body = await request.json()
    const { storeId, action, reason } = body

    if (!storeId || !mongoose.Types.ObjectId.isValid(storeId)) {
      return NextResponse.json({ message: "Invalid storeId" }, { status: 400 })
    }
    if (!["activate", "suspend", "ban"].includes(action)) {
      return NextResponse.json(
        { message: "action must be 'activate', 'suspend', or 'ban'." },
        { status: 400 },
      )
    }

    const store = await User.findById(storeId)
    if (!store || store.role !== "admin") {
      return NextResponse.json({ message: "Store not found" }, { status: 404 })
    }

    if (!store.sellerStatus) {
      store.sellerStatus = {}
    }

    if (action === "activate") {
      store.sellerStatus.isSuspended = false
      store.sellerStatus.suspendedAt = undefined
      store.sellerStatus.suspendedReason = undefined
      store.sellerStatus.isVerified = true
      store.sellerStatus.verifiedAt = store.sellerStatus.verifiedAt ?? new Date()
    } else if (action === "suspend") {
      store.sellerStatus.isSuspended = true
      store.sellerStatus.suspendedAt = new Date()
      store.sellerStatus.suspendedReason = reason?.trim().slice(0, 600) || "Suspended by Super Admin"
    } else {
      store.sellerStatus.isSuspended = true
      store.sellerStatus.suspendedAt = new Date()
      store.sellerStatus.suspendedReason = reason?.trim().slice(0, 600) || "Banned by Super Admin"
    }

    await store.save()

    await AdminAuditLog.create({
      actor: session.user.id,
      action: `store_${action}`,
      targetType: "User",
      targetId: store._id,
      details: {
        storeName: store.storeProfile?.name || store.name,
        reason: reason || null,
      },
      ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    })

    return NextResponse.json({
      message: `Store ${action}d successfully.`,
      storeId: store._id,
      sellerStatus: store.sellerStatus,
    })
  } catch (error) {
    console.error("[superadmin/stores] PUT error:", error)
    return NextResponse.json(
      { message: `Error updating store: ${error}` },
      { status: 500 },
    )
  }
}

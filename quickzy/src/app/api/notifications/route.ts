import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { markRead, getUnreadCount } from "@/lib/notifier"
import PlatformNotification from "@/models/platformNotification.model"
import { NextRequest, NextResponse } from "next/server"

/**
 * GET /api/notifications
 * Get user's notifications (paginated).
 * Query: page, limit, unreadOnly
 */
export async function GET(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const page = Math.max(1, Number(searchParams.get("page")) || 1)
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit")) || 20))
    const unreadOnly = searchParams.get("unreadOnly") === "true"
    const skip = (page - 1) * limit

    const filter: Record<string, unknown> = { user: session.user.id }
    if (unreadOnly) filter.readAt = null

    const [items, total, unreadCount] = await Promise.all([
      PlatformNotification.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PlatformNotification.countDocuments(filter),
      getUnreadCount(session.user.id),
    ])

    return NextResponse.json({
      items,
      total,
      unreadCount,
      page,
      pages: Math.ceil(total / limit),
    })
  } catch (error) {
    console.error("[notifications] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching notifications: ${error}` },
      { status: 500 },
    )
  }
}

/**
 * PUT /api/notifications
 * Mark notification(s) as read.
 * Body: { notificationId } or { markAllRead: true }
 */
export async function PUT(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 })
    }

    const body = await request.json()

    if (body.markAllRead) {
      await PlatformNotification.updateMany(
        { user: session.user.id, readAt: null },
        { $set: { readAt: new Date() } },
      )
      return NextResponse.json({ message: "All notifications marked as read." })
    }

    if (body.notificationId) {
      const success = await markRead(body.notificationId, session.user.id)
      if (!success) {
        return NextResponse.json({ message: "Notification not found or already read." }, { status: 404 })
      }
      return NextResponse.json({ message: "Notification marked as read." })
    }

    return NextResponse.json({ message: "Provide notificationId or markAllRead." }, { status: 400 })
  } catch (error) {
    console.error("[notifications] PUT error:", error)
    return NextResponse.json(
      { message: `Error updating notifications: ${error}` },
      { status: 500 },
    )
  }
}

/**
 * DELETE /api/notifications
 * Delete a specific notification.
 * Body: { notificationId }
 */
export async function DELETE(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 })
    }

    const body = await request.json()
    const { notificationId } = body as { notificationId?: string }

    if (!notificationId) {
      return NextResponse.json({ message: "notificationId is required." }, { status: 400 })
    }

    const result = await PlatformNotification.deleteOne({
      _id: notificationId,
      user: session.user.id,
    })

    if (!result.deletedCount) {
      return NextResponse.json({ message: "Notification not found." }, { status: 404 })
    }

    return NextResponse.json({ message: "Notification deleted." })
  } catch (error) {
    console.error("[notifications] DELETE error:", error)
    return NextResponse.json(
      { message: `Error deleting notification: ${error}` },
      { status: 500 },
    )
  }
}

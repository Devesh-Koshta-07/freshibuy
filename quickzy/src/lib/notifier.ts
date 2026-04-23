import PlatformNotification from "@/models/platformNotification.model"
import User from "@/models/user.model"
import connectDB from "@/lib/db"
import { isWhatsAppConfigured, sendWhatsAppText } from "@/lib/whatsapp/client"
import mongoose from "mongoose"

/**
 * Unified notification helper.
 * Creates dashboard notifications for platform events.
 * Automatically sends WhatsApp messages when channel is 'whatsapp' and configured.
 */

export type NotifyParams = {
  userId: string | mongoose.Types.ObjectId
  type: string
  title: string
  message: string
  href?: string
  channel?: "dashboard" | "whatsapp" | "push"
  data?: Record<string, unknown>
}

/**
 * Send a platform notification to a user.
 * Non-blocking — swallows errors so calling code doesn't fail.
 */
export async function notify(params: NotifyParams): Promise<void> {
  try {
    await connectDB()

    // Always create dashboard notification
    await PlatformNotification.create({
      user: params.userId,
      type: params.type,
      title: params.title.slice(0, 120),
      message: params.message.slice(0, 600),
      href: params.href?.slice(0, 240),
      channel: params.channel || "dashboard",
      data: params.data,
      sentAt: new Date(),
    })

    // If WhatsApp channel, also send via WhatsApp
    if (params.channel === "whatsapp" && isWhatsAppConfigured()) {
      try {
        const user = await User.findById(params.userId).select("mobile").lean()
        const mobile = (user as any)?.mobile
        if (mobile && typeof mobile === "string" && mobile.length >= 10) {
          const phone = mobile.startsWith("+") ? mobile : `+91${mobile}`
          await sendWhatsAppText({
            to: phone,
            text: `${params.title}\n\n${params.message}`,
          })
        }
      } catch (waError) {
        console.error("[notifier] WhatsApp send failed (non-fatal):", waError)
      }
    }
  } catch (error) {
    console.error("[notifier] Failed to send notification:", error)
  }
}

/**
 * Send notifications to multiple users at once.
 */
export async function notifyMany(
  userIds: (string | mongoose.Types.ObjectId)[],
  params: Omit<NotifyParams, "userId">,
): Promise<void> {
  try {
    await connectDB()
    const docs = userIds.map((userId) => ({
      user: userId,
      type: params.type,
      title: params.title.slice(0, 120),
      message: params.message.slice(0, 600),
      href: params.href?.slice(0, 240),
      channel: params.channel || "dashboard",
      data: params.data,
      sentAt: new Date(),
    }))
    await PlatformNotification.insertMany(docs, { ordered: false })
  } catch (error) {
    console.error("[notifier] Failed to send batch notifications:", error)
  }
}

/**
 * Mark a notification as read.
 */
export async function markRead(notificationId: string, userId: string): Promise<boolean> {
  try {
    await connectDB()
    const result = await PlatformNotification.updateOne(
      { _id: notificationId, user: userId, readAt: null },
      { $set: { readAt: new Date() } },
    )
    return result.modifiedCount > 0
  } catch (error) {
    console.error("[notifier] Failed to mark read:", error)
    return false
  }
}

/**
 * Get unread notification count for a user.
 */
export async function getUnreadCount(userId: string): Promise<number> {
  try {
    await connectDB()
    return await PlatformNotification.countDocuments({ user: userId, readAt: null })
  } catch (error) {
    console.error("[notifier] Failed to get unread count:", error)
    return 0
  }
}

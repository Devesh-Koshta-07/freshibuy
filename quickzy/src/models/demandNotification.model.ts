import mongoose from "mongoose"

/**
 * Demand Notification — Tracks automated demand signal notifications sent to Store Owners.
 * Prevents duplicate sending via unique compound index on (demandRequest, store).
 * When a demand request crosses the threshold (e.g. 50 upvotes), matching stores
 * are notified via dashboard and/or WhatsApp.
 */

interface IDemandNotification {
  demandRequest: mongoose.Types.ObjectId
  store: mongoose.Types.ObjectId
  notificationType: "threshold_reached" | "high_demand" | "trending" | "manual_push"
  channel: "dashboard" | "whatsapp" | "push"
  sentAt: Date
  readAt?: Date
}

const demandNotificationSchema = new mongoose.Schema<IDemandNotification>(
  {
    demandRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "DemandRequest",
      required: true,
    },
    store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    notificationType: {
      type: String,
      enum: ["threshold_reached", "high_demand", "trending", "manual_push"],
      required: true,
    },
    channel: {
      type: String,
      enum: ["dashboard", "whatsapp", "push"],
      default: "dashboard",
    },
    sentAt: { type: Date, default: Date.now },
    readAt: { type: Date },
  },
  { timestamps: true },
)

// Prevent duplicate notifications per demand request per store
demandNotificationSchema.index(
  { demandRequest: 1, store: 1 },
  { unique: true },
)
demandNotificationSchema.index({ store: 1, readAt: 1 })

const DemandNotification =
  mongoose.models.DemandNotification ||
  mongoose.model<IDemandNotification>("DemandNotification", demandNotificationSchema)

export default DemandNotification

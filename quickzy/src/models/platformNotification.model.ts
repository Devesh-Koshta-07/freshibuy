import mongoose from 'mongoose'

export interface IPlatformNotification {
  _id?: mongoose.Types.ObjectId
  user: mongoose.Types.ObjectId
  type: string
  title: string
  message: string
  href?: string
  channel: 'dashboard' | 'whatsapp' | 'push'
  data?: Record<string, unknown>
  readAt?: Date
  sentAt?: Date
  createdAt?: Date
  updatedAt?: Date
}

const platformNotificationSchema = new mongoose.Schema<IPlatformNotification>(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: { type: String, required: true, trim: true, maxlength: 48 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 600 },
    href: { type: String, trim: true, maxlength: 240 },
    channel: {
      type: String,
      enum: ['dashboard', 'whatsapp', 'push'],
      default: 'dashboard',
    },
    data: { type: mongoose.Schema.Types.Mixed },
    readAt: { type: Date },
    sentAt: { type: Date },
  },
  { timestamps: true },
)

platformNotificationSchema.index({ user: 1, createdAt: -1 })
platformNotificationSchema.index({ user: 1, readAt: 1 })

const PlatformNotification =
  mongoose.models.PlatformNotification ||
  mongoose.model<IPlatformNotification>('PlatformNotification', platformNotificationSchema)

export default PlatformNotification

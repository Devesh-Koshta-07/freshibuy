import mongoose from 'mongoose'

export interface INotification {
  _id?: mongoose.Types.ObjectId
  user: mongoose.Types.ObjectId
  type: string
  title: string
  message: string
  href?: string
  data?: Record<string, unknown>
  readAt?: Date
  createdAt?: Date
  updatedAt?: Date
}

const notificationSchema = new mongoose.Schema<INotification>(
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
    data: { type: mongoose.Schema.Types.Mixed },
    readAt: { type: Date },
  },
  { timestamps: true },
)

notificationSchema.index({ user: 1, createdAt: -1 })

const Notification =
  mongoose.models.Notification || mongoose.model<INotification>('Notification', notificationSchema)

export default Notification


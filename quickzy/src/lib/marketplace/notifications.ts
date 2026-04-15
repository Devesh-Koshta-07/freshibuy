import mongoose from 'mongoose'

import connectDB from '@/lib/db'
import Notification from '@/models/notification.model'

export async function createNotification({
  userId,
  type,
  title,
  message,
  href,
  data,
}: {
  userId: mongoose.Types.ObjectId
  type: string
  title: string
  message: string
  href?: string
  data?: Record<string, unknown>
}) {
  await connectDB()
  await Notification.create({
    user: userId,
    type,
    title,
    message,
    href,
    data,
  })
}


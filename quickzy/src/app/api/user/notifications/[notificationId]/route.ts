import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import Notification from '@/models/notification.model'

export async function PATCH(request: NextRequest, context: { params: Promise<{ notificationId: string }> }) {
  try {
    const session = await auth()
    const userId = session?.user?.id
    if (!userId) return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })

    const { notificationId } = await context.params
    if (!notificationId || !mongoose.Types.ObjectId.isValid(notificationId)) {
      return NextResponse.json({ message: 'Invalid notification id' }, { status: 400 })
    }

    await connectDB()
    const doc = await Notification.findOneAndUpdate(
      { _id: new mongoose.Types.ObjectId(notificationId), user: new mongoose.Types.ObjectId(userId) },
      { $set: { readAt: new Date() } },
      { new: true },
    )
      .select('_id readAt')
      .lean()

    if (!doc) return NextResponse.json({ message: 'Notification not found' }, { status: 404 })

    return NextResponse.json({ ok: true }, { status: 200 })
  } catch (error) {
    return NextResponse.json({ message: `read notification error ${error}` }, { status: 500 })
  }
}


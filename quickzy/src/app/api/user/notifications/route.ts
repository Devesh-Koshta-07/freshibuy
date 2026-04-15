import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import Notification from '@/models/notification.model'

const DEFAULT_LIMIT = 25
const MAX_LIMIT = 60

const asNumber = (value: string | null) => {
  if (!value) return null
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : null
}

export async function GET(request: NextRequest) {
  try {
    const session = await auth()
    const userId = session?.user?.id
    if (!userId) return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })

    await connectDB()
    const { searchParams } = request.nextUrl
    const limit = Math.min(MAX_LIMIT, Math.max(1, asNumber(searchParams.get('limit')) ?? DEFAULT_LIMIT))
    const cursor = searchParams.get('cursor')
    if (cursor && !mongoose.Types.ObjectId.isValid(cursor)) {
      return NextResponse.json({ message: 'Invalid cursor' }, { status: 400 })
    }

    const query: Record<string, unknown> = { user: new mongoose.Types.ObjectId(userId) }
    if (cursor) query._id = { $lt: new mongoose.Types.ObjectId(cursor) }

    const docs = (await Notification.find(query)
      .sort({ _id: -1 })
      .limit(limit)
      .select('type title message href data readAt createdAt')
      .lean()) as Array<Record<string, unknown>>

    const items = docs.map((doc) => ({
      _id: doc._id ? String(doc._id) : '',
      type: doc.type,
      title: doc.title,
      message: doc.message,
      href: doc.href,
      data: doc.data,
      readAt: doc.readAt ? new Date(String(doc.readAt)).toISOString() : null,
      createdAt: doc.createdAt ? new Date(String(doc.createdAt)).toISOString() : null,
    }))

    const nextCursor = docs.length === limit ? String(docs[docs.length - 1]?._id ?? '') : null
    return NextResponse.json({ items, nextCursor }, { status: 200 })
  } catch (error) {
    return NextResponse.json({ message: `get notifications error ${error}` }, { status: 500 })
  }
}


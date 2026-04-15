import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import Grocery from '@/models/grocery.model'
import SellerEarning from '@/models/sellerEarning.model'

const DEFAULT_LIMIT = 20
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

    const query: Record<string, unknown> = { seller: new mongoose.Types.ObjectId(userId) }
    if (cursor) query._id = { $lt: new mongoose.Types.ObjectId(cursor) }

    const docs = (await SellerEarning.find(query)
      .sort({ _id: -1 })
      .limit(limit)
      .select('order grocery quantity itemTotal sellerShare storeShare platformFee currency payoutStatus createdAt')
      .lean()) as Array<Record<string, unknown>>

    const groceryIds = Array.from(new Set(docs.map((doc) => (doc.grocery ? String(doc.grocery) : '')).filter(Boolean)))
    const groceryDocs = groceryIds.length
      ? ((await Grocery.find({ _id: { $in: groceryIds } }).select('name image store').lean()) as Array<Record<string, unknown>>)
      : []

    const groceryById = new Map<string, Record<string, unknown>>()
    for (const grocery of groceryDocs) {
      const id = grocery._id ? String(grocery._id) : ''
      if (!id) continue
      groceryById.set(id, grocery)
    }

    const items = docs.map((doc) => {
      const groceryId = doc.grocery ? String(doc.grocery) : ''
      const grocery = groceryById.get(groceryId)
      return {
        _id: doc._id ? String(doc._id) : '',
        orderId: doc.order ? String(doc.order) : '',
        grocery: grocery
          ? { _id: groceryId, name: grocery.name, image: grocery.image, storeId: grocery.store ? String(grocery.store) : undefined }
          : { _id: groceryId },
        quantity: doc.quantity,
        itemTotal: doc.itemTotal,
        sellerShare: doc.sellerShare,
        storeShare: doc.storeShare,
        platformFee: doc.platformFee,
        currency: doc.currency,
        payoutStatus: doc.payoutStatus,
        createdAt: doc.createdAt ? new Date(String(doc.createdAt)).toISOString() : undefined,
      }
    })

    const nextCursor = docs.length === limit ? String(docs[docs.length - 1]?._id ?? '') : null
    return NextResponse.json({ items, nextCursor }, { status: 200 })
  } catch (error) {
    return NextResponse.json({ message: `get seller earnings error ${error}` }, { status: 500 })
  }
}


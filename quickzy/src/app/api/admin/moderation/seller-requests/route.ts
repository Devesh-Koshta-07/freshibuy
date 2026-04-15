import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { isPlatformAdmin } from '@/lib/marketplace/permissions'
import SellerRequest from '@/models/sellerRequest.model'
import User from '@/models/user.model'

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
    const adminId = session?.user?.id
    const role = session?.user?.role
    if (!adminId) return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    if (role !== 'admin') return NextResponse.json({ message: 'Unauthorized access' }, { status: 403 })
    if (!isPlatformAdmin(session)) return NextResponse.json({ message: 'Forbidden' }, { status: 403 })

    await connectDB()

    const { searchParams } = request.nextUrl
    const limit = Math.min(MAX_LIMIT, Math.max(1, asNumber(searchParams.get('limit')) ?? DEFAULT_LIMIT))
    const cursor = searchParams.get('cursor')
    const status = searchParams.get('status')
    const moderation = searchParams.get('moderation')

    if (cursor && !mongoose.Types.ObjectId.isValid(cursor)) {
      return NextResponse.json({ message: 'Invalid cursor' }, { status: 400 })
    }

    const query: Record<string, unknown> = {}
    if (status && ['pending', 'approved', 'rejected'].includes(status)) query.status = status
    if (moderation && ['ok', 'flagged', 'blocked'].includes(moderation)) query['moderation.status'] = moderation
    if (cursor) query._id = { $lt: new mongoose.Types.ObjectId(cursor) }

    const docs = (await SellerRequest.find(query)
      .sort({ _id: -1 })
      .limit(limit)
      .select('seller store productName productCategory productPrice commissionOfferPercent status moderation createdAt')
      .lean()) as Array<Record<string, unknown>>

    const sellerIds = Array.from(new Set(docs.map((doc) => (doc.seller ? String(doc.seller) : '')).filter(Boolean)))
    const storeIds = Array.from(new Set(docs.map((doc) => (doc.store ? String(doc.store) : '')).filter(Boolean)))

    const userIds = Array.from(new Set([...sellerIds, ...storeIds]))
    const userDocs = userIds.length
      ? ((await User.find({ _id: { $in: userIds } }).select('name email image role storeProfile sellerStatus').lean()) as Array<Record<string, unknown>>)
      : []

    const userById = new Map<string, Record<string, unknown>>()
    for (const user of userDocs) {
      const id = user._id ? String(user._id) : ''
      if (!id) continue
      userById.set(id, user)
    }

    const items = docs.map((doc) => {
      const sellerId = doc.seller ? String(doc.seller) : ''
      const storeId = doc.store ? String(doc.store) : ''
      const seller = userById.get(sellerId)
      const store = userById.get(storeId)
      const profile = (store?.storeProfile ?? {}) as Record<string, unknown>
      const storeNameFallback = typeof store?.name === 'string' && store.name.trim() ? store.name : 'Store'
      const storeName =
        typeof profile.name === 'string' && profile.name.trim() ? profile.name : storeNameFallback

      return {
        _id: doc._id ? String(doc._id) : '',
        status: doc.status,
        moderation: doc.moderation,
        productName: doc.productName,
        productCategory: doc.productCategory,
        productPrice: doc.productPrice,
        commissionOfferPercent: doc.commissionOfferPercent,
        createdAt: doc.createdAt ? new Date(String(doc.createdAt)).toISOString() : undefined,
        seller: seller
          ? {
              _id: sellerId,
              name: seller.name,
              email: seller.email,
              image: seller.image,
              sellerStatus: seller.sellerStatus,
            }
          : { _id: sellerId },
        store: store
          ? {
              _id: storeId,
              name: storeName,
              email: store.email,
              image: store.image,
            }
          : { _id: storeId },
      }
    })

    const nextCursor = docs.length === limit ? String(docs[docs.length - 1]?._id ?? '') : null
    return NextResponse.json({ items, nextCursor }, { status: 200 })
  } catch (error) {
    return NextResponse.json({ message: `moderation list seller requests error ${error}` }, { status: 500 })
  }
}


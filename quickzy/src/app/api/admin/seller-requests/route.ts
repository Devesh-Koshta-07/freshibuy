import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import SellerRequest from '@/models/sellerRequest.model'
import User from '@/models/user.model'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50

const asNumber = (value: string | null) => {
  if (!value) return null
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : null
}

export async function GET(request: NextRequest) {
  try {
    const session = await auth()
    const storeId = session?.user?.id
    const role = session?.user?.role

    if (!storeId) return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    if (role !== 'admin') return NextResponse.json({ message: 'Unauthorized access' }, { status: 403 })

    await connectDB()

    const { searchParams } = request.nextUrl
    const limit = Math.min(MAX_LIMIT, Math.max(1, asNumber(searchParams.get('limit')) ?? DEFAULT_LIMIT))
    const cursor = searchParams.get('cursor')
    const status = searchParams.get('status')

    if (cursor && !mongoose.Types.ObjectId.isValid(cursor)) {
      return NextResponse.json({ message: 'Invalid cursor' }, { status: 400 })
    }

    const query: Record<string, unknown> = { store: new mongoose.Types.ObjectId(storeId) }
    if (status && ['pending', 'approved', 'rejected'].includes(status)) {
      query.status = status
    }
    if (cursor) {
      query._id = { $lt: new mongoose.Types.ObjectId(cursor) }
    }

    const docs = (await SellerRequest.find(query)
      .sort({ _id: -1 })
      .limit(limit)
      .select(
        'seller productName productCategory productPrice productUnit availableQuantity imageUrls pickupLocation commissionOfferPercent negotiation status moderation decision createdAt',
      )
      .lean()) as Array<Record<string, unknown>>

    const sellerIds = Array.from(new Set(docs.map((doc) => (doc.seller ? String(doc.seller) : '')).filter(Boolean)))
    const sellerDocs = sellerIds.length
      ? ((await User.find({ _id: { $in: sellerIds } }).select('name email mobile image sellerStatus').lean()) as Array<Record<string, unknown>>)
      : []

    const sellerById = new Map<string, Record<string, unknown>>()
    for (const seller of sellerDocs) {
      const id = seller._id ? String(seller._id) : ''
      if (!id) continue
      sellerById.set(id, seller)
    }

    const items = docs.map((doc) => {
      const sellerId = doc.seller ? String(doc.seller) : ''
      const seller = sellerById.get(sellerId)
      return {
        _id: doc._id ? String(doc._id) : '',
        seller: seller
          ? {
              _id: sellerId,
              name: seller.name,
              email: seller.email,
              mobile: seller.mobile,
              image: seller.image,
              sellerStatus: seller.sellerStatus,
            }
          : { _id: sellerId },
        productName: doc.productName,
        productCategory: doc.productCategory,
        productPrice: doc.productPrice,
        productUnit: doc.productUnit,
        availableQuantity: doc.availableQuantity,
        imageUrls: doc.imageUrls,
        pickupLocation: doc.pickupLocation,
        commissionOfferPercent: doc.commissionOfferPercent,
        negotiation: doc.negotiation,
        status: doc.status,
        moderation: doc.moderation,
        decision: doc.decision,
        createdAt: doc.createdAt ? new Date(String(doc.createdAt)).toISOString() : undefined,
      }
    })

    const nextCursor = docs.length === limit ? String(docs[docs.length - 1]?._id ?? '') : null
    return NextResponse.json({ items, nextCursor }, { status: 200 })
  } catch (error) {
    return NextResponse.json({ message: `get admin seller requests error ${error}` }, { status: 500 })
  }
}


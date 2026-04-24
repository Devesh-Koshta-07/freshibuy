import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { invalidateAllProductCaches } from '@/lib/productCache'
import Grocery from '@/models/grocery.model'
import Order from '@/models/order.model'
import Review from '@/models/review.model'
import User from '@/models/user.model'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 60

const asNumber = (value: string | null) => {
  if (!value) return null
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : null
}

const toObjectId = (value: string) => new mongoose.Types.ObjectId(value)

const getReviewSummary = async (groceryId: mongoose.Types.ObjectId) => {
  const [aggregate] = await Review.aggregate<{ ratingAvg?: number; reviewCount?: number }>([
    { $match: { grocery: groceryId } },
    {
      $group: {
        _id: null,
        ratingAvg: { $avg: '$rating' },
        reviewCount: { $sum: 1 },
      },
    },
  ])

  return {
    rating: Number.isFinite(aggregate?.ratingAvg) ? Number((aggregate?.ratingAvg ?? 0).toFixed(1)) : 0,
    reviewCount: typeof aggregate?.reviewCount === 'number' ? aggregate.reviewCount : 0,
  }
}

const syncGroceryReviewSummary = async (groceryId: mongoose.Types.ObjectId) => {
  const summary = await getReviewSummary(groceryId)

  await Grocery.findByIdAndUpdate(groceryId, {
    $set: {
      rating: summary.rating,
      reviewCount: summary.reviewCount,
    },
  })

  await invalidateAllProductCaches(String(groceryId))

  return summary
}

const syncSellerReviewSummary = async (sellerId: mongoose.Types.ObjectId) => {
  const [aggregate] = await Review.aggregate<{ ratingAvg?: number; reviewCount?: number }>([
    { $match: { seller: sellerId } },
    {
      $group: {
        _id: null,
        ratingAvg: { $avg: '$rating' },
        reviewCount: { $sum: 1 },
      },
    },
  ])

  await User.updateOne(
    { _id: sellerId },
    {
      $set: {
        'sellerStatus.ratingAvg':
          Number.isFinite(aggregate?.ratingAvg) ? Number((aggregate?.ratingAvg ?? 0).toFixed(1)) : 0,
        'sellerStatus.ratingCount': typeof aggregate?.reviewCount === 'number' ? aggregate.reviewCount : 0,
      },
    },
  )
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl
    const groceryId = searchParams.get('groceryId')
    const cursor = searchParams.get('cursor')
    const limit = Math.min(MAX_LIMIT, Math.max(1, asNumber(searchParams.get('limit')) ?? DEFAULT_LIMIT))

    if (!groceryId || !mongoose.Types.ObjectId.isValid(groceryId)) {
      return NextResponse.json({ message: 'Invalid groceryId' }, { status: 400 })
    }
    if (cursor && !mongoose.Types.ObjectId.isValid(cursor)) {
      return NextResponse.json({ message: 'Invalid cursor' }, { status: 400 })
    }

    await connectDB()

    const groceryObjectId = toObjectId(groceryId)
    const query: Record<string, unknown> = { grocery: groceryObjectId }
    if (cursor) query._id = { $lt: toObjectId(cursor) }

    const docs = (await Review.find(query)
      .sort({ _id: -1 })
      .limit(limit)
      .select('author rating comment createdAt')
      .lean()) as Array<Record<string, unknown>>

    const authorIds = Array.from(new Set(docs.map((doc) => (doc.author ? String(doc.author) : '')).filter(Boolean)))
    const authors = authorIds.length
      ? ((await User.find({ _id: { $in: authorIds } }).select('name image').lean()) as unknown as Array<Record<string, unknown>>)
      : []

    const authorById = new Map<string, Record<string, unknown>>()
    for (const author of authors) {
      const id = author._id ? String(author._id) : ''
      if (!id) continue
      authorById.set(id, author)
    }

    const items = docs.map((doc) => {
      const authorId = doc.author ? String(doc.author) : ''
      const author = authorById.get(authorId)
      return {
        _id: doc._id ? String(doc._id) : '',
        rating: doc.rating,
        comment: doc.comment,
        createdAt: doc.createdAt ? new Date(String(doc.createdAt)).toISOString() : null,
        author: author ? { _id: authorId, name: author.name, image: author.image } : { _id: authorId },
      }
    })

    const grocery = (await Grocery.findById(groceryObjectId)
      .select('rating reviewCount')
      .lean()) as { rating?: unknown; reviewCount?: unknown } | null
    const nextCursor = docs.length === limit ? String(docs[docs.length - 1]?._id ?? '') : null
    return NextResponse.json(
      {
        items,
        nextCursor,
        summary: {
          rating: typeof grocery?.rating === 'number' && Number.isFinite(grocery.rating) ? grocery.rating : 0,
          reviewCount:
            typeof grocery?.reviewCount === 'number' && Number.isFinite(grocery.reviewCount) ? grocery.reviewCount : 0,
        },
      },
      { status: 200 },
    )
  } catch (error) {
    return NextResponse.json({ message: `get reviews error ${error}` }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    const userId = session?.user?.id
    if (!userId) return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })

    const payload = (await request.json().catch(() => null)) as { groceryId?: unknown; rating?: unknown; comment?: unknown } | null
    const groceryId = typeof payload?.groceryId === 'string' ? payload.groceryId : ''
    if (!groceryId || !mongoose.Types.ObjectId.isValid(groceryId)) {
      return NextResponse.json({ message: 'Invalid groceryId' }, { status: 400 })
    }

    const ratingRaw = typeof payload?.rating === 'number' ? payload.rating : Number(payload?.rating)
    if (!Number.isFinite(ratingRaw) || ratingRaw < 1 || ratingRaw > 5) {
      return NextResponse.json({ message: 'Rating must be between 1 and 5' }, { status: 400 })
    }
    const rating = Math.round(ratingRaw)
    const comment = typeof payload?.comment === 'string' ? payload.comment.trim().slice(0, 600) : ''

    await connectDB()

    const groceryObjectId = toObjectId(groceryId)
    const authorObjectId = toObjectId(userId)

    const order = await Order.findOne({
      user: authorObjectId,
      status: 'delivered',
      'items.grocery': groceryObjectId,
    })
      .select('_id')
      .lean()

    if (!order) {
      return NextResponse.json({ message: 'You can review this only after receiving the order.' }, { status: 403 })
    }

    const grocery = await Grocery.findById(groceryId).select('store seller').lean()
    if (!grocery) {
      return NextResponse.json({ message: 'Grocery not found' }, { status: 404 })
    }

    const existingReview = await Review.findOne({ grocery: groceryObjectId, author: authorObjectId }).select('_id').lean()

    let reviewId = ''
    let statusCode = 201

    if (existingReview?._id) {
      await Review.updateOne(
        { _id: existingReview._id },
        {
          $set: {
            store: grocery.store,
            seller: grocery.seller,
            rating,
            comment,
          },
        },
      )
      reviewId = String(existingReview._id)
      statusCode = 200
    } else {
      const created = await Review.create({
        grocery: groceryObjectId,
        store: grocery.store,
        seller: grocery.seller,
        author: authorObjectId,
        rating,
        comment,
      })
      reviewId = String(created._id)
    }

    const summary = await syncGroceryReviewSummary(groceryObjectId)

    if (grocery.seller) {
      await syncSellerReviewSummary(toObjectId(String(grocery.seller)))
    }

    const author = await User.findById(authorObjectId).select('name image').lean()

    return NextResponse.json(
      {
        ok: true,
        reviewId,
        summary,
        item: {
          _id: reviewId,
          rating,
          comment,
          createdAt: new Date().toISOString(),
          author: {
            _id: userId,
            name: author?.name ?? session.user?.name ?? 'Freshiby User',
            image: author?.image ?? session.user?.image ?? null,
          },
        },
      },
      { status: statusCode },
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.includes('E11000') || message.toLowerCase().includes('duplicate')) {
      return NextResponse.json({ message: 'We hit a duplicate review race. Please try again.' }, { status: 409 })
    }
    return NextResponse.json({ message: `create review error ${error}` }, { status: 500 })
  }
}

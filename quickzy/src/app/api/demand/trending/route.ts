import { NextRequest, NextResponse } from 'next/server'

import connectDB from '@/lib/db'
import DemandRequest from '@/models/demandRequest.model'

export async function GET(request: NextRequest) {
  try {
    await connectDB()

    const city = request.nextUrl.searchParams.get('city')?.trim()
    const area = request.nextUrl.searchParams.get('area')?.trim()

    const filter: Record<string, unknown> = { status: { $ne: 'fulfilled' } }
    if (city) filter.city = { $regex: new RegExp(city, 'i') }
    if (area) filter.area = { $regex: new RegExp(area, 'i') }

    const items = await DemandRequest.find(filter)
      .sort({ upvoteCount: -1, preorderCount: -1, commentCount: -1, createdAt: -1 })
      .limit(20)
      .lean()

    const normalizedItems = items
      .map((item) => ({
        _id: String(item._id),
        productName: item.productName,
        category: item.category,
        area: item.area ?? undefined,
        city: item.city,
        status: item.status,
        upvoteCount: Number(item.upvoteCount ?? 0),
        downvoteCount: Number(item.downvoteCount ?? 0),
        preorderCount: Number(item.preorderCount ?? 0),
        commentCount: Number(item.commentCount ?? 0),
        score: Number(item.upvoteCount ?? 0) - Number(item.downvoteCount ?? 0),
        photoUrl: item.photoUrl ?? item.imageUrls?.[0] ?? undefined,
      }))
      .sort(
        (left, right) =>
          right.score - left.score ||
          right.preorderCount - left.preorderCount ||
          right.commentCount - left.commentCount,
      )
      .slice(0, 10)

    return NextResponse.json({ items: normalizedItems })
  } catch (error) {
    console.error('[demand/trending] GET error:', error)
    return NextResponse.json(
      { message: `Error fetching trending demands: ${error}` },
      { status: 500 },
    )
  }
}

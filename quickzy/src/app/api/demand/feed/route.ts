import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import DemandPreorder from '@/models/demandPreorder.model'
import DemandRequest from '@/models/demandRequest.model'
import DemandUpvote from '@/models/demandUpvote.model'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const category = searchParams.get('category')?.trim()
    const city = searchParams.get('city')?.trim()
    const area = searchParams.get('area')?.trim()
    const status = searchParams.get('status')?.trim()
    const query = searchParams.get('query')?.trim()
    const sort = searchParams.get('sort') || 'trending'
    const page = Math.max(1, Number(searchParams.get('page')) || 1)
    const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit')) || 20))

    await connectDB()
    const session = await auth()

    const filter: Record<string, unknown> = {}
    if (category) filter.category = category
    if (city) filter.city = { $regex: new RegExp(city, 'i') }
    if (area) filter.area = { $regex: new RegExp(area, 'i') }
    if (query) {
      filter.$or = [
        { productName: { $regex: new RegExp(query, 'i') } },
        { productDescription: { $regex: new RegExp(query, 'i') } },
        { category: { $regex: new RegExp(query, 'i') } },
        { city: { $regex: new RegExp(query, 'i') } },
        { area: { $regex: new RegExp(query, 'i') } },
      ]
    }
    if (status && ['open', 'trending', 'high_demand', 'fulfilled'].includes(status)) {
      filter.status = status
    }

    const sortObj: Record<string, 1 | -1> =
      sort === 'newest'
        ? { createdAt: -1 }
        : sort === 'most_wanted'
        ? { upvoteCount: -1, preorderCount: -1, createdAt: -1 }
        : { upvoteCount: -1, preorderCount: -1, createdAt: -1 }

    const skip = (page - 1) * limit

    const [items, total] = await Promise.all([
      DemandRequest.find(filter)
        .sort(sortObj)
        .skip(skip)
        .limit(limit)
        .populate('user', 'name username image')
        .lean(),
      DemandRequest.countDocuments(filter),
    ])

    const requestIds = items.map((item) => item._id)

    const [userVotes, userPreorders] = session?.user?.id
      ? await Promise.all([
          DemandUpvote.find({
            request: { $in: requestIds },
            user: session.user.id,
          })
            .select('request value')
            .lean(),
          DemandPreorder.find({
            request: { $in: requestIds },
            user: session.user.id,
          })
            .select('request status')
            .lean(),
        ])
      : [[], []]

    const voteMap = new Map(userVotes.map((vote) => [String(vote.request), Number(vote.value)]))
    const preorderMap = new Map(
      userPreorders.map((entry) => [String(entry.request), String(entry.status || 'interest')]),
    )

    const normalizedItems = items.map((item) => {
      const id = String(item._id)
      const upvoteCount = Number(item.upvoteCount ?? 0)
      const downvoteCount = Number(item.downvoteCount ?? 0)
      const preorderCount = Number(item.preorderCount ?? 0)
      const preorderStatus = preorderMap.get(id)

      return {
        _id: id,
        productName: item.productName,
        description: item.productDescription ?? undefined,
        category: item.category,
        area: item.area ?? undefined,
        city: item.city,
        status: item.status,
        upvoteCount,
        downvoteCount,
        preorderCount,
        score: upvoteCount - downvoteCount,
        commentCount: Number(item.commentCount ?? 0),
        priceRange: item.priceRange ?? undefined,
        photoUrl: item.photoUrl ?? item.imageUrls?.[0] ?? undefined,
        imageUrls: Array.isArray(item.imageUrls) ? item.imageUrls : [],
        hasUpvoted: voteMap.get(id) === 1,
        hasDownvoted: voteMap.get(id) === -1,
        hasPreordered: Boolean(preorderStatus),
        hasLockedPreorder: preorderStatus === 'locked_in',
        fulfilledProductId: item.fulfilledProductId ? String(item.fulfilledProductId) : undefined,
        createdAt: item.createdAt,
        submittedBy:
          item.user && typeof item.user === 'object'
            ? {
                name: 'name' in item.user ? item.user.name : undefined,
                image: 'image' in item.user ? item.user.image : undefined,
              }
            : undefined,
      }
    })

    if (sort === 'trending') {
      normalizedItems.sort(
        (left, right) =>
          right.score - left.score ||
          right.preorderCount - left.preorderCount ||
          right.commentCount - left.commentCount ||
          new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
      )
    }

    return NextResponse.json({
      items: normalizedItems,
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  } catch (error) {
    console.error('[demand/feed] GET error:', error)
    return NextResponse.json(
      { message: `Error fetching demand feed: ${error}` },
      { status: 500 },
    )
  }
}

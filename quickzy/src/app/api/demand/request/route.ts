import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import connectDB from '@/lib/db'
import DemandRequest from '@/models/demandRequest.model'
import CreditWallet from '@/models/creditWallet.model'
import { awardDGP } from '@/lib/dgpRewards'

const MAX_DAILY_REQUESTS = 5
const CREDIT_REWARD = 5

/**
 * POST /api/demand/request
 * Submit a new demand request (rate-limited to 5/day per user).
 * Awards +5 credits to the user's wallet on submission.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    await connectDB()

    const body = await request.json()
    const { productName, category, description, priceRangeMin, priceRangeMax, city, photo } = body

    // Validate required fields
    if (!productName?.trim()) {
      return NextResponse.json({ message: 'Product name is required' }, { status: 400 })
    }
    if (!category?.trim()) {
      return NextResponse.json({ message: 'Category is required' }, { status: 400 })
    }

    // Rate limiting: max 5 requests per day per user
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayCount = await DemandRequest.countDocuments({
      user: session.user.id,
      createdAt: { $gte: today },
    })

    if (todayCount >= MAX_DAILY_REQUESTS) {
      return NextResponse.json(
        { message: `Daily limit reached (${MAX_DAILY_REQUESTS}/day). Try again tomorrow.` },
        { status: 429 },
      )
    }

    // Create demand request
    const demandRequest = await DemandRequest.create({
      user: session.user.id,
      productName: productName.trim(),
      category: category.trim(),
      productDescription: description?.trim() || '',
      priceRange: {
        min: priceRangeMin ?? 0,
        max: priceRangeMax ?? 200,
      },
      city: city?.trim() || '',
      photoUrl: photo || '',
      status: 'open',
      upvoteCount: 0,
    })

    // Award credits — use upsert to handle first-time and returning users
    await CreditWallet.findOneAndUpdate(
      { user: session.user.id },
      {
        $inc: { balance: CREDIT_REWARD },
        $push: {
          transactions: {
            type: 'credit',
            amount: CREDIT_REWARD,
            reason: `Demand request submitted: ${productName.trim()}`,
            createdAt: new Date(),
          },
        },
      },
      { upsert: true, new: true },
    )

    // PULSE 3.0 — Award Demand Genome Points (DGP) for the demand signal
    const categoryPath = `grocery/${(category || '').trim().toLowerCase().replace(/\s+/g, '-')}`
    const dgpResult = await awardDGP({
      userId: session.user.id,
      categoryPath,
      action: 'request',
    })

    return NextResponse.json(
      {
        message: 'Request submitted successfully',
        request: demandRequest,
        creditsEarned: CREDIT_REWARD,
        dgpAwarded: dgpResult.awarded,
      },
      { status: 201 },
    )
  } catch (error) {
    console.error('[demand/request] Error:', error)
    return NextResponse.json(
      { message: `Failed to submit demand request: ${error}` },
      { status: 500 },
    )
  }
}

/**
 * GET /api/demand/request
 * Fetch the demand feed — paginated, filterable by category and city.
 */
export async function GET(request: NextRequest) {
  try {
    await connectDB()

    const { searchParams } = new URL(request.url)
    const page = Math.max(1, parseInt(searchParams.get('page') || '1'))
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '20')))
    const category = searchParams.get('category') || ''
    const city = searchParams.get('city') || ''
    const area = searchParams.get('area') || ''
    const sort = searchParams.get('sort') || 'newest' // newest | trending | upvotes

    const filter: Record<string, unknown> = { status: 'open' }
    if (category) filter.category = category
    if (city) filter.city = { $regex: city, $options: 'i' }
    if (area) filter.area = { $regex: area, $options: 'i' }

    let sortObj: Record<string, 1 | -1> = { createdAt: -1 }
    if (sort === 'upvotes') sortObj = { upvoteCount: -1, createdAt: -1 }

    // ── Trending uses HackerNews-style ranking ────────────────────────
    // score = (upvotes - downvotes + 1)^0.8 / (ageInHours + 2)^1.2
    // Recent hot posts rank above older cold posts
    if (sort === 'trending') {
      const pipeline: any[] = [
        { $match: filter },
        {
          $addFields: {
            _score: {
              $divide: [
                {
                  $pow: [
                    { $add: [{ $subtract: [{ $ifNull: ['$upvoteCount', 0] }, { $ifNull: ['$downvoteCount', 0] }] }, 1] },
                    0.8,
                  ],
                },
                {
                  $pow: [
                    {
                      $add: [
                        { $divide: [{ $subtract: [new Date(), '$createdAt'] }, 3600000] }, // age in hours
                        2,
                      ],
                    },
                    1.2,
                  ],
                },
              ],
            },
          },
        },
        { $sort: { _score: -1 as const } },
        { $skip: (page - 1) * limit },
        { $limit: limit },
        {
          $lookup: {
            from: 'users',
            localField: 'user',
            foreignField: '_id',
            as: '_user',
            pipeline: [{ $project: { name: 1, image: 1 } }],
          },
        },
        {
          $addFields: {
            user: { $arrayElemAt: ['$_user', 0] },
          },
        },
        {
          $project: {
            productName: 1, category: 1, productDescription: 1, city: 1, area: 1,
            upvoteCount: 1, downvoteCount: 1, commentCount: 1, preorderCount: 1,
            priceRange: 1, photoUrl: 1, imageUrls: 1, status: 1, createdAt: 1,
            user: 1, _score: 1,
          },
        },
      ]

      const [trendingRequests, total] = await Promise.all([
        DemandRequest.aggregate(pipeline),
        DemandRequest.countDocuments(filter),
      ])

      return NextResponse.json({
        requests: trendingRequests,
        total,
        page,
        totalPages: Math.ceil(total / limit),
      })
    }

    const [requests, total] = await Promise.all([
      DemandRequest.find(filter)
        .sort(sortObj)
        .skip((page - 1) * limit)
        .limit(limit)
        .select('productName category productDescription city area upvoteCount downvoteCount commentCount preorderCount priceRange photoUrl imageUrls status createdAt user')
        .populate('user', 'name image')
        .lean(),
      DemandRequest.countDocuments(filter),
    ])

    return NextResponse.json({
      requests,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    })
  } catch (error) {
    console.error('[demand/request GET] Error:', error)
    return NextResponse.json(
      { message: `Failed to fetch demand feed: ${error}` },
      { status: 500 },
    )
  }
}

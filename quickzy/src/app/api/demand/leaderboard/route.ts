import { NextRequest, NextResponse } from 'next/server'

import connectDB from '@/lib/db'
import CreditWallet from '@/models/creditWallet.model'
import DemandRequest from '@/models/demandRequest.model'
import User from '@/models/user.model'

export async function GET(request: NextRequest) {
  try {
    await connectDB()

    const { searchParams } = new URL(request.url)
    const city = searchParams.get('city')?.trim()
    const area = searchParams.get('area')?.trim()

    const filter: Record<string, unknown> = {}
    if (city) filter.city = { $regex: new RegExp(city, 'i') }
    if (area) filter.area = { $regex: new RegExp(area, 'i') }

    const [topRequestsRaw, topUsersRaw, wallets] = await Promise.all([
      DemandRequest.find(filter)
        .sort({ upvoteCount: -1, preorderCount: -1, commentCount: -1, createdAt: -1 })
        .limit(10)
        .select('productName city area upvoteCount downvoteCount preorderCount')
        .lean(),
      DemandRequest.aggregate([
        ...(Object.keys(filter).length ? [{ $match: filter }] : []),
        {
          $group: {
            _id: '$user',
            requestsSubmitted: { $sum: 1 },
            totalUpvotes: { $sum: '$upvoteCount' },
            totalPreorders: { $sum: '$preorderCount' },
            fulfilledRequests: {
              $sum: {
                $cond: [{ $eq: ['$status', 'fulfilled'] }, 1, 0],
              },
            },
          },
        },
        { $sort: { fulfilledRequests: -1, totalUpvotes: -1, totalPreorders: -1 } },
        { $limit: 12 },
      ]),
      CreditWallet.find({}).select('user balance').lean(),
    ])

    const walletMap = new Map(wallets.map((wallet) => [String(wallet.user), Number(wallet.balance ?? 0)]))
    const userIds = topUsersRaw.map((entry) => entry._id).filter(Boolean)
    const users = userIds.length
      ? await User.find({ _id: { $in: userIds } }).select('name image').lean()
      : []
    const userMap = new Map(users.map((user) => [String(user._id), user]))

    return NextResponse.json({
      topRequests: topRequestsRaw.map((item, index) => ({
        rank: index + 1,
        _id: String(item._id),
        productName: item.productName,
        city: item.city,
        area: item.area ?? '',
        score: Number(item.upvoteCount ?? 0) - Number(item.downvoteCount ?? 0),
        preorderCount: Number(item.preorderCount ?? 0),
      })),
      topUsers: topUsersRaw.map((entry, index) => {
        const user = userMap.get(String(entry._id))
        return {
          rank: index + 1,
          userId: String(entry._id),
          name: user?.name ?? 'Freshiby Scout',
          image: user?.image ?? '',
          requestsSubmitted: Number(entry.requestsSubmitted ?? 0),
          totalUpvotes: Number(entry.totalUpvotes ?? 0),
          totalPreorders: Number(entry.totalPreorders ?? 0),
          fulfilledRequests: Number(entry.fulfilledRequests ?? 0),
          walletBalance: walletMap.get(String(entry._id)) ?? 0,
        }
      }),
    })
  } catch (error) {
    console.error('[demand/leaderboard] GET error:', error)
    return NextResponse.json(
      { message: `Error fetching leaderboard: ${error}` },
      { status: 500 },
    )
  }
}

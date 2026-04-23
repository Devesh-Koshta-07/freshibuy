import mongoose from 'mongoose'
import { NextResponse } from 'next/server'

import connectDB from '@/lib/db'
import DemandPreorder from '@/models/demandPreorder.model'
import DemandRequest from '@/models/demandRequest.model'
import DemandUpvote from '@/models/demandUpvote.model'
import { auth } from '@/auth'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ message: 'Invalid request id' }, { status: 400 })
    }

    await connectDB()
    const session = await auth()

    const requestDoc = await DemandRequest.findById(id)
      .populate('user', 'name username image')
      .populate('comments.user', 'name username image')
      .lean()

    if (!requestDoc) {
      return NextResponse.json({ message: 'Demand request not found' }, { status: 404 })
    }

    let voteValue = 0
    let preorderStatus: string | null = null
    if (session?.user?.id) {
      const [vote, preorder] = await Promise.all([
        DemandUpvote.findOne({ request: id, user: session.user.id }).select('value').lean(),
        DemandPreorder.findOne({ request: id, user: session.user.id }).select('status').lean(),
      ])
      voteValue = Number(vote?.value ?? 0)
      preorderStatus = preorder?.status ? String(preorder.status) : null
    }

    const comments = Array.isArray(requestDoc.comments)
      ? [...requestDoc.comments].sort(
          (left, right) =>
            new Date(right.createdAt ?? 0).getTime() - new Date(left.createdAt ?? 0).getTime(),
        )
      : []

    return NextResponse.json({
      item: {
        _id: String(requestDoc._id),
        productName: requestDoc.productName,
        description: requestDoc.productDescription ?? '',
        category: requestDoc.category,
        area: requestDoc.area ?? '',
        city: requestDoc.city,
        status: requestDoc.status,
        upvoteCount: Number(requestDoc.upvoteCount ?? 0),
        downvoteCount: Number(requestDoc.downvoteCount ?? 0),
        preorderCount: Number(requestDoc.preorderCount ?? 0),
        commentCount: Number(requestDoc.commentCount ?? 0),
        score: Number(requestDoc.upvoteCount ?? 0) - Number(requestDoc.downvoteCount ?? 0),
        priceRange: requestDoc.priceRange ?? undefined,
        photoUrl: requestDoc.photoUrl ?? requestDoc.imageUrls?.[0] ?? undefined,
        imageUrls: Array.isArray(requestDoc.imageUrls) ? requestDoc.imageUrls : [],
        hasUpvoted: voteValue === 1,
        hasDownvoted: voteValue === -1,
        hasPreordered: Boolean(preorderStatus),
        hasLockedPreorder: preorderStatus === 'locked_in',
        fulfilledProductId: requestDoc.fulfilledProductId ? String(requestDoc.fulfilledProductId) : undefined,
        createdAt: requestDoc.createdAt,
        moderatorFlag: requestDoc.moderatorFlag ?? '',
        submittedBy:
          requestDoc.user && typeof requestDoc.user === 'object'
            ? {
                name: 'name' in requestDoc.user ? requestDoc.user.name : undefined,
                image: 'image' in requestDoc.user ? requestDoc.user.image : undefined,
              }
            : undefined,
        comments,
      },
    })
  } catch (error) {
    console.error('[demand/[id]] GET error:', error)
    return NextResponse.json(
      { message: `Error fetching demand request: ${error}` },
      { status: 500 },
    )
  }
}

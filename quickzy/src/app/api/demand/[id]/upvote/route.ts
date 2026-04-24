import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import connectDB from '@/lib/db'
import DemandRequest from '@/models/demandRequest.model'
import DemandUpvote from '@/models/demandUpvote.model'
import CreditWallet from '@/models/creditWallet.model'

const UPVOTE_CREDIT = 2

/**
 * POST /api/demand/[id]/upvote
 * Toggle upvote on a demand request. Awards +2 credits on first upvote.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const { id } = await params
    await connectDB()

    // Accept { value: 1 } for upvote, { value: -1 } for downvote
    let voteValue: 1 | -1 = 1
    try {
      const body = await req.json()
      if (body.value === -1) voteValue = -1
    } catch {
      // No body or invalid JSON → default upvote
    }

    const demandReq = await DemandRequest.findById(id)
    if (!demandReq) {
      return NextResponse.json({ message: 'Demand request not found' }, { status: 404 })
    }

    // Prevent self-vote
    if (demandReq.user?.toString() === session.user.id) {
      return NextResponse.json({ message: 'Cannot vote on your own request' }, { status: 400 })
    }

    // Check existing vote
    const existingVote = await DemandUpvote.findOne({
      user: session.user.id,
      request: id,
    })

    if (existingVote) {
      if (existingVote.value === voteValue) {
        // Same vote again → toggle off
        const field = voteValue === 1 ? 'upvoteCount' : 'downvoteCount'
        await DemandUpvote.deleteOne({ _id: existingVote._id })
        await DemandRequest.findByIdAndUpdate(id, { $inc: { [field]: -1 } })

        const updated = await DemandRequest.findById(id).lean()
        return NextResponse.json({
          message: 'Vote removed',
          upvoted: false,
          downvoted: false,
          upvoteCount: (updated as any /* eslint-disable-line @typescript-eslint/no-explicit-any */)?.upvoteCount ?? 0,
          downvoteCount: (updated as any /* eslint-disable-line @typescript-eslint/no-explicit-any */)?.downvoteCount ?? 0,
        })
      } else {
        // Switching vote (up→down or down→up)
        const oldField = existingVote.value === 1 ? 'upvoteCount' : 'downvoteCount'
        const newField = voteValue === 1 ? 'upvoteCount' : 'downvoteCount'
        existingVote.value = voteValue
        await existingVote.save()
        await DemandRequest.findByIdAndUpdate(id, {
          $inc: { [oldField]: -1, [newField]: 1 },
        })

        const updated = await DemandRequest.findById(id).lean()
        return NextResponse.json({
          message: voteValue === 1 ? 'Upvoted!' : 'Downvoted',
          upvoted: voteValue === 1,
          downvoted: voteValue === -1,
          upvoteCount: (updated as any /* eslint-disable-line @typescript-eslint/no-explicit-any */)?.upvoteCount ?? 0,
          downvoteCount: (updated as any /* eslint-disable-line @typescript-eslint/no-explicit-any */)?.downvoteCount ?? 0,
        })
      }
    }

    // New vote
    await DemandUpvote.create({
      user: session.user.id,
      request: id,
      value: voteValue,
    })

    const field = voteValue === 1 ? 'upvoteCount' : 'downvoteCount'
    const updated = await DemandRequest.findByIdAndUpdate(
      id,
      { $inc: { [field]: 1 } },
      { new: true },
    )

    // Award credits only for upvotes
    let creditsEarned = 0
    if (voteValue === 1) {
      await CreditWallet.create({
        user: session.user.id,
        type: 'credit',
        amount: UPVOTE_CREDIT,
        reason: `Upvoted demand: ${demandReq.productName}`,
        referenceType: 'demand_upvote',
        referenceId: id,
      })
      creditsEarned = UPVOTE_CREDIT
    }

    return NextResponse.json({
      message: voteValue === 1 ? 'Upvoted!' : 'Downvoted',
      upvoted: voteValue === 1,
      downvoted: voteValue === -1,
      upvoteCount: updated?.upvoteCount ?? 0,
      downvoteCount: (updated as any /* eslint-disable-line @typescript-eslint/no-explicit-any */)?.downvoteCount ?? 0,
      creditsEarned,
    })
  } catch (error) {
    console.error('[demand/upvote] Error:', error)
    return NextResponse.json(
      { message: `Failed to vote: ${error}` },
      { status: 500 },
    )
  }
}

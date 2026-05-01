import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import connectDB from '@/lib/db'
import DemandRequest from '@/models/demandRequest.model'
import DemandUpvote from '@/models/demandUpvote.model'
import CreditWallet from '@/models/creditWallet.model'
import { awardDGP } from '@/lib/dgpRewards'
import redis, { redisGet, redisSet, redisDel } from '@/lib/redis'

const UPVOTE_CREDIT = 2
const VOTE_LOCK_TTL = 5 // seconds — prevents double-click race conditions
const VOTE_COUNT_CACHE_TTL = 300 // 5 minutes
const RATE_LIMIT_WINDOW = 60 // 1 minute
const RATE_LIMIT_MAX = 30 // max votes per minute

// ── Redis key helpers ────────────────────────────────────────────────
const lockKey = (userId: string, requestId: string) => `vote:lock:${userId}:${requestId}`
const countKey = (requestId: string) => `vote:count:${requestId}`
const userVoteKey = (userId: string, requestId: string) => `vote:user:${userId}:${requestId}`
const rateLimitKey = (userId: string) => `vote:ratelimit:${userId}`

/**
 * POST /api/demand/[id]/upvote
 *
 * Production-grade voting system:
 * 1. Distributed lock (Redis) prevents double-click race conditions
 * 2. Redis-cached vote counts — avoids heavy DB reads
 * 3. Per-user vote state cached — instant "did I vote?" checks
 * 4. Rate limiting — 30 votes/minute per user
 * 5. Socket.io real-time broadcast to all connected clients
 * 6. Atomic MongoDB operations with unique constraint fallback
 * 7. DGP + credit rewards on first upvote
 *
 * Body: { value: 1 | -1 }
 * Response: { upvoted, downvoted, upvoteCount, downvoteCount, score, creditsEarned, dgpAwarded }
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    // ── 1. Auth ──────────────────────────────────────────────────────
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Sign in to vote' }, { status: 401 })
    }
    const userId = session.user.id
    const { id: requestId } = await params

    // ── 2. Rate limit (Redis) ────────────────────────────────────────
    const rlKey = rateLimitKey(userId)
    const currentRate = await redis.incr(rlKey)
    if (currentRate === 1) await redis.expire(rlKey, RATE_LIMIT_WINDOW)
    if (currentRate > RATE_LIMIT_MAX) {
      return NextResponse.json(
        { message: 'Too many votes. Please slow down.', retryAfter: RATE_LIMIT_WINDOW },
        { status: 429 },
      )
    }

    // ── 3. Distributed lock (prevents double-click) ──────────────────
    const lk = lockKey(userId, requestId)
    const acquired = await redis.set(lk, '1', 'EX', VOTE_LOCK_TTL, 'NX')
    if (!acquired) {
      return NextResponse.json(
        { message: 'Vote is being processed. Please wait.' },
        { status: 409 },
      )
    }

    try {
      // Parse vote value
      let voteValue: 1 | -1 = 1
      try {
        const body = await req.json()
        if (body.value === -1) voteValue = -1
      } catch { /* default upvote */ }

      await connectDB()

      // ── 4. Validate demand request exists ───────────────────────────
      const demandReq = await DemandRequest.findById(requestId)
        .select('_id productName category user upvoteCount downvoteCount')
        .lean()
      if (!demandReq) {
        return NextResponse.json({ message: 'Demand request not found' }, { status: 404 })
      }

      // Prevent self-vote
      if ((demandReq as any).user?.toString() === userId) {
        return NextResponse.json({ message: 'Cannot vote on your own request' }, { status: 400 })
      }

      // ── 5. Check existing vote (DB unique constraint is backup) ─────
      const existingVote = await DemandUpvote.findOne({
        user: userId,
        request: requestId,
      })

      let upvoted = false
      let downvoted = false
      let creditsEarned = 0
      let dgpAwarded = 0

      if (existingVote) {
        if (existingVote.value === voteValue) {
          // ── Toggle OFF (same vote again) ──────────────────────────
          const field = voteValue === 1 ? 'upvoteCount' : 'downvoteCount'
          await DemandUpvote.deleteOne({ _id: existingVote._id })
          await DemandRequest.findByIdAndUpdate(requestId, { $inc: { [field]: -1 } })
        } else {
          // ── Switch vote (up→down or down→up) ──────────────────────
          const oldField = existingVote.value === 1 ? 'upvoteCount' : 'downvoteCount'
          const newField = voteValue === 1 ? 'upvoteCount' : 'downvoteCount'
          existingVote.value = voteValue
          await existingVote.save()
          await DemandRequest.findByIdAndUpdate(requestId, {
            $inc: { [oldField]: -1, [newField]: 1 },
          })
          upvoted = voteValue === 1
          downvoted = voteValue === -1
        }
      } else {
        // ── New vote ────────────────────────────────────────────────
        try {
          await DemandUpvote.create({
            user: userId,
            request: requestId,
            value: voteValue,
          })
        } catch (err: any) {
          // Unique constraint violation — already voted (race condition caught)
          if (err?.code === 11000) {
            return NextResponse.json(
              { message: 'Already voted' },
              { status: 409 },
            )
          }
          throw err
        }

        const field = voteValue === 1 ? 'upvoteCount' : 'downvoteCount'
        await DemandRequest.findByIdAndUpdate(requestId, { $inc: { [field]: 1 } })
        upvoted = voteValue === 1
        downvoted = voteValue === -1

        // Award credits + DGP only for upvotes
        if (voteValue === 1) {
          await CreditWallet.create({
            user: userId,
            type: 'credit',
            amount: UPVOTE_CREDIT,
            reason: `Upvoted demand: ${(demandReq as any).productName}`,
            referenceType: 'demand_upvote',
            referenceId: requestId,
          }).catch(() => {}) // non-critical

          creditsEarned = UPVOTE_CREDIT

          // PULSE 3.0 — Award DGP for upvote
          if ((demandReq as any).category) {
            const categoryPath = `grocery/${(demandReq as any).category.toLowerCase().replace(/\s+/g, '-')}`
            try {
              const dgpResult = await awardDGP({ userId, categoryPath, action: 'upvote' })
              dgpAwarded = dgpResult.awarded
            } catch { /* non-critical */ }
          }

          // ── Notify the demand request owner ─────────────────────────
          const ownerId = (demandReq as any).user?.toString()
          if (ownerId && ownerId !== userId) {
            try {
              const { notify } = await import('@/lib/notifier')
              await notify({
                userId: ownerId,
                type: 'demand_upvote',
                title: '👍 Someone upvoted your request!',
                message: `Your demand for "${(demandReq as any).productName}" got a new upvote.`,
                href: `/demand/${requestId}`,
              }).catch(() => {})
            } catch { /* non-critical */ }
          }
        }
      }

      // ── 6. Get fresh counts from DB and update Redis cache ─────────
      const fresh = await DemandRequest.findById(requestId)
        .select('upvoteCount downvoteCount')
        .lean() as any

      const upvoteCount = fresh?.upvoteCount ?? 0
      const downvoteCount = fresh?.downvoteCount ?? 0
      const score = upvoteCount - downvoteCount

      // Cache counts in Redis
      await redisSet(
        countKey(requestId),
        JSON.stringify({ up: upvoteCount, down: downvoteCount, score }),
        VOTE_COUNT_CACHE_TTL,
      )

      // Cache user's vote state
      if (upvoted || downvoted) {
        await redisSet(
          userVoteKey(userId, requestId),
          upvoted ? 'up' : 'down',
          VOTE_COUNT_CACHE_TTL,
        )
      } else {
        await redisDel(userVoteKey(userId, requestId))
      }

      // ── 7. Socket.io real-time broadcast ───────────────────────────
      try {
        const socketUrl = process.env.NEXT_PUBLIC_SOCKET_SERVER
        if (socketUrl) {
          await fetch(`${socketUrl}/notify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              event: 'demand:vote:updated',
              room: 'role:user',
              data: {
                requestId,
                upvoteCount,
                downvoteCount,
                score,
                updatedAt: new Date().toISOString(),
              },
            }),
          }).catch(() => {})
        }
      } catch { /* socket non-critical */ }

      // ── 8. Response ────────────────────────────────────────────────
      return NextResponse.json({
        upvoted,
        downvoted,
        upvoteCount,
        downvoteCount,
        score,
        creditsEarned,
        dgpAwarded,
      })
    } finally {
      // ── Always release the distributed lock ────────────────────────
      await redisDel(lk)
    }
  } catch (error) {
    console.error('[demand/upvote] Error:', error)
    return NextResponse.json(
      { message: `Failed to vote: ${error}` },
      { status: 500 },
    )
  }
}

/**
 * GET /api/demand/[id]/upvote
 *
 * Returns cached vote counts + current user's vote state.
 * Redis-first, DB fallback — handles millions of reads without DB load.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth()
    const { id: requestId } = await params
    const userId = session?.user?.id

    // ── Try Redis cache first ────────────────────────────────────────
    const cachedCounts = await redisGet(countKey(requestId))
    let upvoteCount: number
    let downvoteCount: number

    if (cachedCounts) {
      const parsed = JSON.parse(cachedCounts)
      upvoteCount = parsed.up ?? 0
      downvoteCount = parsed.down ?? 0
    } else {
      // Cache miss — query DB and cache
      await connectDB()
      const demand = await DemandRequest.findById(requestId)
        .select('upvoteCount downvoteCount')
        .lean() as any

      if (!demand) {
        return NextResponse.json({ message: 'Not found' }, { status: 404 })
      }

      upvoteCount = demand.upvoteCount ?? 0
      downvoteCount = demand.downvoteCount ?? 0

      // Warm cache
      await redisSet(
        countKey(requestId),
        JSON.stringify({ up: upvoteCount, down: downvoteCount, score: upvoteCount - downvoteCount }),
        VOTE_COUNT_CACHE_TTL,
      )
    }

    // ── Check user's vote state ──────────────────────────────────────
    let userVote: 'up' | 'down' | null = null
    if (userId) {
      const cachedVote = await redisGet(userVoteKey(userId, requestId))
      if (cachedVote === 'up' || cachedVote === 'down') {
        userVote = cachedVote
      } else {
        // Cache miss — check DB
        await connectDB()
        const vote = await DemandUpvote.findOne({ user: userId, request: requestId })
          .select('value')
          .lean() as any
        if (vote) {
          userVote = vote.value === 1 ? 'up' : 'down'
          await redisSet(userVoteKey(userId, requestId), userVote, VOTE_COUNT_CACHE_TTL)
        }
      }
    }

    void req.url
    return NextResponse.json({
      upvoteCount,
      downvoteCount,
      score: upvoteCount - downvoteCount,
      upvoted: userVote === 'up',
      downvoted: userVote === 'down',
    })
  } catch (error) {
    console.error('[demand/upvote GET] Error:', error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}

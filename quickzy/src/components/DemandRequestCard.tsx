'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowBigDown,
  ArrowBigUp,
  BellRing,
  Clock3,
  MapPin,
  MessageCircle,
  ShieldAlert,
  Tag,
  TrendingUp,
} from 'lucide-react'
import toast from 'react-hot-toast'

type DemandComment = {
  _id?: string
  text: string
  createdAt?: string
  user?: {
    name?: string
    image?: string
  }
}

type DemandRequest = {
  _id: string
  productName: string
  category: string
  description?: string
  area?: string
  city: string
  status: 'open' | 'trending' | 'high_demand' | 'fulfilled'
  upvoteCount: number
  downvoteCount?: number
  preorderCount?: number
  commentCount?: number
  hasUpvoted?: boolean
  hasDownvoted?: boolean
  hasPreordered?: boolean
  hasLockedPreorder?: boolean
  createdAt: string
  priceRange?: { min?: number; max?: number }
  photoUrl?: string
  imageUrls?: string[]
  fulfilledProductId?: string
  submittedBy?: { name?: string; image?: string }
}

const statusStyle: Record<string, string> = {
  open: 'border-emerald-300/18 bg-emerald-400/12 text-emerald-100',
  trending: 'border-orange-300/18 bg-orange-400/12 text-orange-100',
  high_demand: 'border-red-300/18 bg-red-400/12 text-red-100',
  fulfilled: 'border-sky-300/18 bg-sky-400/12 text-sky-100',
}

const safeTimeAgo = (date: string) => {
  const diff = Date.now() - new Date(date).getTime()
  const mins = Math.max(0, Math.floor(diff / 60000))
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}

const formatPriceRange = (priceRange?: { min?: number; max?: number }) => {
  if (!priceRange?.min && !priceRange?.max) return null
  if (priceRange.min && priceRange.max) return `₹${priceRange.min} - ₹${priceRange.max}`
  if (priceRange.min) return `From ₹${priceRange.min}`
  return `Up to ₹${priceRange?.max}`
}

const resolveLockFee = (priceRange?: { min?: number; max?: number }) => {
  const min = Number(priceRange?.min ?? 0)
  const max = Number(priceRange?.max ?? 0)
  const midpoint = min && max ? (min + max) / 2 : max || min || 299
  return Math.max(19, Math.min(149, Math.round(midpoint * 0.03)))
}

export default function DemandRequestCard({
  item,
  onVoteChange,
  onPreorderChange,
}: {
  item: DemandRequest
  onVoteChange?: (
    id: string,
    payload: { upvoteCount: number; downvoteCount: number; voteValue: number; score: number },
  ) => void
  onPreorderChange?: (
    id: string,
    payload: { preorderCount: number; preordered: boolean; lockedIn?: boolean },
  ) => void
}) {
  const [voting, setVoting] = useState(false)
  const [preordering, setPreordering] = useState(false)
  const [localVoteValue, setLocalVoteValue] = useState(item.hasUpvoted ? 1 : item.hasDownvoted ? -1 : 0)
  const [localUpvotes, setLocalUpvotes] = useState(item.upvoteCount)
  const [localDownvotes, setLocalDownvotes] = useState(item.downvoteCount ?? 0)
  const [localPreorders, setLocalPreorders] = useState(item.preorderCount ?? 0)
  const [localPreordered, setLocalPreordered] = useState(Boolean(item.hasPreordered))
  const [localLockedIn, setLocalLockedIn] = useState(Boolean(item.hasLockedPreorder))
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [comments, setComments] = useState<DemandComment[]>([])
  const [commentText, setCommentText] = useState('')
  const [submittingComment, setSubmittingComment] = useState(false)
  const [reporting, setReporting] = useState(false)

  const score = localUpvotes - localDownvotes
  const primaryImage = item.imageUrls?.[0] || item.photoUrl || ''
  const locationLabel = item.area ? `${item.area}, ${item.city}` : item.city
  const priceRangeLabel = useMemo(() => formatPriceRange(item.priceRange), [item.priceRange])
  const lockFee = useMemo(() => resolveLockFee(item.priceRange), [item.priceRange])
  const preorderLabel = localLockedIn || localPreordered ? 'Notify me' : preordering ? 'Opening...' : `Lock in ₹${lockFee}`

  const loadComments = async () => {
    if (commentsLoading) return
    setCommentsLoading(true)
    try {
      const res = await fetch(`/api/demand/comment/${item._id}?limit=20`, {
        credentials: 'include',
        cache: 'no-store',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Failed to load comments')
      setComments(Array.isArray(data.comments) ? data.comments : [])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load comments')
    } finally {
      setCommentsLoading(false)
    }
  }

  const handleVote = async (value: 1 | -1) => {
    if (voting) return
    setVoting(true)

    const previousVoteValue = localVoteValue
    const previousUpvotes = localUpvotes
    const previousDownvotes = localDownvotes

    let nextVoteValue = previousVoteValue
    let nextUpvotes = previousUpvotes
    let nextDownvotes = previousDownvotes

    if (previousVoteValue === value) {
      nextVoteValue = 0
      if (value === 1) nextUpvotes = Math.max(0, previousUpvotes - 1)
      else nextDownvotes = Math.max(0, previousDownvotes - 1)
    } else if (previousVoteValue === 0) {
      nextVoteValue = value
      if (value === 1) nextUpvotes = previousUpvotes + 1
      else nextDownvotes = previousDownvotes + 1
    } else if (value === 1) {
      nextVoteValue = 1
      nextUpvotes = previousUpvotes + 1
      nextDownvotes = Math.max(0, previousDownvotes - 1)
    } else {
      nextVoteValue = -1
      nextDownvotes = previousDownvotes + 1
      nextUpvotes = Math.max(0, previousUpvotes - 1)
    }

    setLocalVoteValue(nextVoteValue)
    setLocalUpvotes(nextUpvotes)
    setLocalDownvotes(nextDownvotes)

    try {
      const res = await fetch(`/api/demand/upvote/${item._id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ value }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Failed to vote')

      setLocalVoteValue(Number(data.voteValue ?? nextVoteValue))
      setLocalUpvotes(Number(data.upvoteCount ?? nextUpvotes))
      setLocalDownvotes(Number(data.downvoteCount ?? nextDownvotes))
      onVoteChange?.(item._id, {
        upvoteCount: Number(data.upvoteCount ?? nextUpvotes),
        downvoteCount: Number(data.downvoteCount ?? nextDownvotes),
        voteValue: Number(data.voteValue ?? nextVoteValue),
        score: Number(data.score ?? nextUpvotes - nextDownvotes),
      })
    } catch (error) {
      setLocalVoteValue(previousVoteValue)
      setLocalUpvotes(previousUpvotes)
      setLocalDownvotes(previousDownvotes)
      toast.error(error instanceof Error ? error.message : 'Failed to vote')
    } finally {
      setVoting(false)
    }
  }

  const handlePreorder = async () => {
    if (preordering || localLockedIn) return
    setPreordering(true)
    try {
      const res = await fetch(`/api/demand/preorder/${item._id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ mode: 'checkout' }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Failed to start lock-in checkout')

      setLocalPreordered(true)
      setLocalPreorders(Number(data.preorderCount ?? localPreorders))
      onPreorderChange?.(item._id, {
        preorderCount: Number(data.preorderCount ?? localPreorders),
        preordered: true,
        lockedIn: false,
      })

      if (data.url) {
        window.location.href = data.url
        return
      }

      toast.success(data.message || 'Preorder interest saved')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to start checkout')
    } finally {
      setPreordering(false)
    }
  }

  const handleCommentToggle = async () => {
    const nextState = !commentsOpen
    setCommentsOpen(nextState)
    if (nextState && comments.length === 0) {
      await loadComments()
    }
  }

  const submitComment = async () => {
    if (!commentText.trim() || submittingComment) return
    setSubmittingComment(true)
    try {
      const res = await fetch(`/api/demand/comment/${item._id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ text: commentText.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Failed to comment')
      setCommentText('')
      setComments((prev) => [data.comment, ...prev])
      toast.success('Comment posted')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to comment')
    } finally {
      setSubmittingComment(false)
    }
  }

  const handleReport = async () => {
    if (reporting) return
    const reason = window.prompt('Why are you reporting this request?')
    if (!reason?.trim()) return
    setReporting(true)
    try {
      const res = await fetch(`/api/demand/report/${item._id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ reason }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Failed to report')
      toast.success('Reported for moderator review')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to report')
    } finally {
      setReporting(false)
    }
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="group overflow-hidden rounded-[2rem] border border-white/10 bg-[linear-gradient(180deg,rgba(16,25,20,0.96)_0%,rgba(11,20,16,0.94)_100%)] shadow-[0_34px_80px_-46px_rgba(0,0,0,0.9)]"
    >
      {primaryImage ? (
        <Link href={`/demand/${item._id}`} className="relative block h-56 overflow-hidden">
          <Image
            src={primaryImage}
            alt={item.productName}
            fill
            className="object-cover transition duration-500 group-hover:scale-[1.03]"
            sizes="(max-width: 768px) 100vw, 50vw"
          />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(2,8,6,0.1)_0%,rgba(2,8,6,0.78)_100%)]" />
          <div className="absolute left-5 top-5 flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] ${statusStyle[item.status] || statusStyle.open}`}
            >
              {item.status === 'trending' || item.status === 'high_demand' ? (
                <TrendingUp className="h-3 w-3" />
              ) : null}
              {item.status.replace('_', ' ')}
            </span>
          </div>
          <div className="absolute right-5 top-5 rounded-full border border-white/10 bg-black/25 px-3 py-1 text-xs font-semibold text-white/72 backdrop-blur-xl">
            {safeTimeAgo(item.createdAt)}
          </div>
        </Link>
      ) : null}

      <div className="space-y-4 p-5">
        {!primaryImage ? (
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] ${statusStyle[item.status] || statusStyle.open}`}
            >
              {item.status === 'trending' || item.status === 'high_demand' ? (
                <TrendingUp className="h-3 w-3" />
              ) : null}
              {item.status.replace('_', ' ')}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-white/42">
              <Clock3 className="h-3.5 w-3.5" />
              {safeTimeAgo(item.createdAt)}
            </span>
          </div>
        ) : null}

        <div className="space-y-3">
          <Link href={`/demand/${item._id}`} className="block">
            <h3 className="text-[1.55rem] font-extrabold tracking-[-0.04em] text-white">{item.productName}</h3>
          </Link>
          <div className="flex flex-wrap items-center gap-3 text-sm text-white/54">
            <span className="inline-flex items-center gap-1.5">
              <Tag className="h-3.5 w-3.5 text-orange-200/82" />
              {item.category}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-emerald-300/85" />
              {locationLabel}
            </span>
          </div>
          {priceRangeLabel ? (
            <div className="inline-flex rounded-full border border-emerald-300/12 bg-emerald-400/8 px-3 py-1 text-xs font-semibold text-emerald-100">
              {priceRangeLabel}
            </div>
          ) : null}
          {item.description ? (
            <p className="line-clamp-3 text-sm leading-6 text-white/62">{item.description}</p>
          ) : null}
        </div>

        <div className="flex items-center gap-2 rounded-[1.4rem] border border-white/8 bg-white/[0.03] p-2">
          <motion.button
            whileTap={{ scale: 0.97 }}
            disabled={voting}
            onClick={() => void handleVote(1)}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-[1.1rem] px-3 py-3 text-sm font-semibold transition ${
              localVoteValue === 1
                ? 'bg-emerald-500/18 text-emerald-100'
                : 'bg-white/[0.04] text-white/64 hover:bg-white/[0.07]'
            }`}
          >
            <ArrowBigUp className={`h-5 w-5 ${localVoteValue === 1 ? 'fill-current' : ''}`} />
            <span>{localUpvotes}</span>
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.97 }}
            disabled={preordering || localLockedIn}
            onClick={() => void handlePreorder()}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-[1.1rem] px-3 py-3 text-sm font-semibold transition ${
              localPreordered || localLockedIn
                ? 'bg-white/[0.08] text-white/42'
                : 'bg-gradient-to-r from-emerald-500 to-green-400 text-[#07110b]'
            }`}
          >
            <BellRing className="h-4.5 w-4.5" />
            <span>{preorderLabel}</span>
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.97 }}
            disabled={voting}
            onClick={() => void handleVote(-1)}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-[1.1rem] px-3 py-3 text-sm font-semibold transition ${
              localVoteValue === -1
                ? 'bg-red-500/18 text-red-100'
                : 'bg-white/[0.04] text-white/64 hover:bg-white/[0.07]'
            }`}
          >
            <ArrowBigDown className={`h-5 w-5 ${localVoteValue === -1 ? 'fill-current' : ''}`} />
            <span>{localDownvotes}</span>
          </motion.button>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/8 pt-4">
          <button
            type="button"
            onClick={() => void handleCommentToggle()}
            className="inline-flex items-center gap-2 rounded-full border border-white/8 bg-white/[0.03] px-3 py-2 text-sm font-semibold text-white/68 transition hover:bg-white/[0.05]"
          >
            <MessageCircle className="h-4 w-4 text-sky-300/82" />
            {item.commentCount ?? comments.length}
          </button>
          <Link href={`/demand/${item._id}`} className="text-sm font-semibold text-emerald-200/85">
            Open thread
          </Link>
          <button
            type="button"
            onClick={() => void handleReport()}
            className="inline-flex items-center gap-2 rounded-full border border-white/8 bg-white/[0.03] px-3 py-2 text-sm font-semibold text-white/58 transition hover:bg-white/[0.05]"
          >
            <ShieldAlert className="h-4 w-4 text-orange-200/82" />
            Report
          </button>
        </div>

        {commentsOpen ? (
          <div className="space-y-3 rounded-[1.5rem] border border-white/8 bg-white/[0.03] p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-white">Conversation</p>
              <Link href={`/demand/${item._id}`} className="text-xs font-semibold text-emerald-200/85">
                Open full thread
              </Link>
            </div>

            <div className="space-y-3">
              {commentsLoading ? (
                <p className="text-sm text-white/45">Loading comments...</p>
              ) : comments.length ? (
                comments.map((comment, index) => (
                  <div
                    key={comment._id ?? `${comment.text}-${index}`}
                    className="rounded-[1.2rem] border border-white/8 bg-[#101915] px-4 py-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white/82">
                        {comment.user?.name || 'Freshiby user'}
                      </span>
                      <span className="text-xs text-white/32">
                        {comment.createdAt ? safeTimeAgo(comment.createdAt) : 'now'}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-white/62">{comment.text}</p>
                  </div>
                ))
              ) : (
                <p className="text-sm text-white/45">No comments yet. Start the thread.</p>
              )}
            </div>

            <div className="flex gap-2">
              <input
                value={commentText}
                onChange={(event) => setCommentText(event.target.value)}
                placeholder="Add context, alternate brand names, pack size, or why your area wants this..."
                className="h-12 flex-1 rounded-[1.1rem] border border-white/8 bg-[#101915] px-4 text-sm text-white outline-none placeholder:text-white/24"
              />
              <button
                type="button"
                onClick={() => void submitComment()}
                disabled={!commentText.trim() || submittingComment}
                className="rounded-[1.1rem] bg-emerald-500 px-4 text-sm font-semibold text-[#06110a] disabled:opacity-45"
              >
                Post
              </button>
            </div>
          </div>
        ) : null}

        {item.status === 'fulfilled' && item.fulfilledProductId ? (
          <Link
            href={`/product/${item.fulfilledProductId}`}
            className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-200/90"
          >
            View live product
          </Link>
        ) : null}
      </div>
    </motion.article>
  )
}

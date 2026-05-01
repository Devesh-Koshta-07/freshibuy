'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import { AlertTriangle, ArrowLeft, ChevronDown, ChevronUp, Flame, MapPin, MessageCircle, ShieldAlert, ShoppingBag, Sparkles, Tag, Store, Snowflake, BadgeCheck, Package, RefreshCcw, ThumbsUp, ThumbsDown, MessageSquare, Share2, Calendar, User as UserIcon, Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'

import { getBlurDataURL, getOptimizedImageUrl } from '@/lib/image'
import dynamic from 'next/dynamic'

const DynamicRecommendationCarousel = dynamic(() => import('@/components/RecommendationCarousel'), {
  loading: () => (
    <div className="grid gap-4 md:grid-cols-2">
      {Array.from({ length: 2 }).map((_, index) => (
        <div
          key={`product-recommendation-placeholder-${index}`}
          className="h-[280px] animate-pulse rounded-[1.8rem] border border-[#dce6dc] bg-white/75 dark:border-[#1a2620] dark:bg-white/5"
        />
      ))}
    </div>
  ),
})

type DemandComment = {
  _id?: string
  text: string
  createdAt?: string
  user?: {
    name?: string
    image?: string
  }
}

type DemandDetail = {
  _id: string
  productName: string
  description?: string
  category: string
  area?: string
  city: string
  status: 'open' | 'trending' | 'high_demand' | 'fulfilled'
  upvoteCount: number
  downvoteCount: number
  preorderCount: number
  commentCount: number
  hasUpvoted?: boolean
  hasDownvoted?: boolean
  hasPreordered?: boolean
  hasLockedPreorder?: boolean
  priceRange?: { min?: number; max?: number }
  photoUrl?: string
  imageUrls?: string[]
  fulfilledProductId?: string
  createdAt: string
  moderatorFlag?: string
  submittedBy?: { name?: string; image?: string }
  comments: DemandComment[]
}

const formatIndianPrice = (value: number) => {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value)
}

const moneyRange = (range?: { min?: number; max?: number }) => {
  if (!range?.min && !range?.max) return null
  if (range.min && range.max) return `${formatIndianPrice(range.min)} - ${formatIndianPrice(range.max)}`
  if (range.min) return `From ${formatIndianPrice(range.min)}`
  return `Up to ${formatIndianPrice(range.max ?? 0)}`
}

const compactDateTime = (value: string) =>
  new Date(value).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })

const FEATURE_META: Record<
  string,
  {
    icon: typeof Store
    label: string
    sub: string
    color: string
    bg: string
  }
> = {
  'Trending Demand': {
    icon: Flame,
    label: 'Trending Demand',
    sub: 'High community interest',
    color: 'text-[#4ADE80]',
    bg: 'bg-[#1E3A2A]',
  },
  'Community Sourced': {
    icon: Sparkles,
    label: 'Community Sourced',
    sub: 'Requested by local shoppers',
    color: 'text-[#60A5FA]',
    bg: 'bg-[#1C2B1C]',
  },
  'Pre-order Ready': {
    icon: Package,
    label: 'Pre-order Ready',
    sub: 'Commit to buy when available',
    color: 'text-[#FBBF24]',
    bg: 'bg-[#2A3D2A]',
  },
}

export default function DemandRequestDetailClient({ requestId }: { requestId: string }) {
  const searchParams = useSearchParams()
  const [item, setItem] = useState<DemandDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [commentText, setCommentText] = useState('')
  const [submittingComment, setSubmittingComment] = useState(false)
  const [selectedImage, setSelectedImage] = useState(0)
  const [preordering, setPreordering] = useState(false)

  useEffect(() => {
    const lockinState = searchParams.get('lockin')
    if (lockinState === 'success') toast.success('Lock-in fee paid. We will notify you when the listing goes live.')
    if (lockinState === 'cancelled') toast.error('Lock-in checkout was cancelled.')
  }, [searchParams])

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/demand/${requestId}`, { credentials: 'include', cache: 'no-store' })
        const data = await res.json()
        if (!res.ok) throw new Error(data.message || 'Failed to load request')
        setItem(data.item)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to load request')
      } finally {
        setLoading(false)
      }
    }

    void load()
  }, [requestId])

  const submitComment = async () => {
    if (!commentText.trim() || submittingComment) return
    setSubmittingComment(true)
    try {
      const res = await fetch(`/api/demand/comment/${requestId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ text: commentText.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Failed to comment')

      setCommentText('')
      setItem((current) =>
        current
          ? {
              ...current,
              commentCount: current.commentCount + 1,
              comments: [
                {
                  _id: data.comment?._id,
                  text: data.comment?.text ?? '',
                  createdAt: data.comment?.createdAt ?? new Date().toISOString(),
                  user: {
                    name: data.comment?.userName ?? 'Freshiby user',
                    image: data.comment?.userImage ?? '',
                  },
                },
                ...current.comments,
              ],
            }
          : current,
      )
      toast.success('Comment posted')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to comment')
    } finally {
      setSubmittingComment(false)
    }
  }

  const handleVote = async (value: 1 | -1) => {
    try {
      const res = await fetch(`/api/demand/${requestId}/upvote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ value }),
      })
      const data = await res.json()
      if (res.ok) {
        setItem((prev) =>
          prev
            ? {
                ...prev,
                upvoteCount: data.upvoteCount ?? prev.upvoteCount,
                downvoteCount: data.downvoteCount ?? prev.downvoteCount,
                hasUpvoted: data.upvoted,
                hasDownvoted: data.downvoted,
              }
            : prev,
        )
        if (data.creditsEarned) toast.success(`+${data.creditsEarned} credits earned!`)
      } else {
        toast.error(data.message || 'Failed to vote')
      }
    } catch {
      toast.error('Network error')
    }
  }

  const reportRequest = async () => {
    const reason = window.prompt('Why are you reporting this request?')
    if (!reason?.trim()) return

    try {
      const res = await fetch(`/api/demand/report/${requestId}`, {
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
    }
  }

  const handlePreorder = async () => {
    if (preordering) return
    setPreordering(true)
    try {
      const res = await fetch(`/api/demand/preorder/${requestId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      })
      const data = await res.json()
      if (!res.ok) {
        if (res.status === 401) {
          toast.error('Sign in to pre-order')
        } else {
          throw new Error(data.message || 'Failed to pre-order')
        }
        return
      }
      // Server returns { preordered: boolean, preorderCount: number }
      setItem((prev) =>
        prev ? {
          ...prev,
          hasPreordered: data.preordered ?? !prev.hasPreordered,
          preorderCount: data.preorderCount ?? prev.preorderCount,
        } : prev,
      )
      if (data.preordered) {
        toast.success('Pre-order placed! You\'ll be notified when available.', { icon: '🛒' })
        if (data.creditsEarned) toast.success(`+${data.creditsEarned} credits earned!`)
      } else {
        toast('Pre-order removed', { icon: '↩️' })
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to pre-order')
    } finally {
      setPreordering(false)
    }
  }

  const images = useMemo(() => {
    if (!item) return ['/placeholder.png']
    const heroImages = item.imageUrls?.length ? item.imageUrls : item.photoUrl ? [item.photoUrl] : []
    return heroImages.length > 0 ? heroImages : [`https://placehold.co/600x600/1a2e1a/22c55e?text=${encodeURIComponent(item.productName.slice(0, 20))}`]
  }, [item])

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
      </div>
    )
  }

  if (!item) {
    return (
      <div className="text-center py-20">
        <p className="text-lg font-semibold text-[#335044] dark:text-white/60">Demand request not found.</p>
        <Link href="/demand" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          <ArrowLeft className="h-4 w-4" />
          Back to FreshPulse
        </Link>
      </div>
    )
  }

  const locationLabel = item.area ? `${item.area}, ${item.city}` : item.city
  const priceRange = moneyRange(item.priceRange)
  
  const highlights = [
    FEATURE_META['Trending Demand'],
    FEATURE_META['Community Sourced'],
    FEATURE_META['Pre-order Ready']
  ]

  const score = item.upvoteCount - item.downvoteCount

  return (
    <div className="freshiby-luxe-page">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/demand" className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          <ArrowLeft className="h-4 w-4" />
          Back to FreshPulse
        </Link>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
          {/* LEFT SIDE: Image Gallery */}
          <div className="space-y-4">
            <motion.div
              key={selectedImage}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.24 }}
              className="relative aspect-square overflow-hidden rounded-3xl border border-white/12 bg-[linear-gradient(180deg,rgba(36,51,36,0.96)_0%,rgba(15,26,15,0.98)_100%)] shadow-[0_24px_48px_rgba(0,0,0,0.28)]"
            >
              <Image
                src={images[selectedImage]}
                fill
                alt={item.productName}
                className="object-contain p-8"
                sizes="(max-width: 1024px) 100vw, 50vw"
                priority
                unoptimized={images[selectedImage]?.includes('placehold.co')}
                placeholder="blur"
                blurDataURL={getBlurDataURL('#eef3ef')}
              />
            </motion.div>

            {images.length > 1 ? (
              <div className="flex gap-3 overflow-x-auto pb-2">
                {images.map((image, index) => (
                  <button
                    key={`${image}-${index}`}
                    onClick={() => setSelectedImage(index)}
                    className={`relative h-20 w-20 flex-shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                      index === selectedImage
                        ? 'border-[#22C55E] shadow-[0_0_0_2px_rgba(34,197,94,0.3)]'
                        : 'border-white/12 hover:border-[#22C55E]/50'
                    }`}
                  >
                    <Image
                      src={image}
                      fill
                      alt={`${item.productName} view ${index + 1}`}
                      className="object-contain p-2"
                      sizes="80px"
                      unoptimized={image?.includes('placehold.co')}
                      placeholder="blur"
                      blurDataURL={getBlurDataURL('#eef3ef')}
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* RIGHT SIDE: Info & Actions */}
          <div className="flex flex-col gap-6">
            <span className="inline-flex w-fit rounded-full bg-[radial-gradient(circle_at_20%_30%,rgba(255,255,255,0.12),transparent_60%),linear-gradient(90deg,#166534,#22C55E_55%,#16A34A)] px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-white shadow-[0_14px_24px_-18px_rgba(34,197,94,0.46)]">
              {item.category}
            </span>

            <h1 className="text-3xl font-bold tracking-tight text-[#052614] dark:text-white sm:text-4xl">
              {item.productName}
            </h1>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/16 bg-emerald-500/10 px-3 py-1.5 text-sm font-semibold text-emerald-500">
                <MapPin className="h-4 w-4" />
                {locationLabel}
              </div>
              <span className="text-sm text-[var(--freshiby-text-muted)]">
                {compactDateTime(item.createdAt)}
              </span>
            </div>

            {priceRange && (
              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-bold tabular-nums text-[#4ADE80]">
                  {'\u20B9'}{priceRange.replace('From ₹', '').replace('Up to ₹', '')}
                </span>
                <span className="text-lg text-[var(--freshiby-text-muted)]">
                  {priceRange.includes('From') ? 'Budget Minimum' : priceRange.includes('Up to') ? 'Budget Maximum' : 'Expected Budget'}
                </span>
              </div>
            )}

            {item.moderatorFlag ? (
              <div className="rounded-[1.35rem] border border-red-200/45 bg-red-50/60 p-4 text-sm text-red-800 dark:border-red-400/15 dark:bg-red-500/6 dark:text-red-200">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{item.moderatorFlag}</p>
                </div>
              </div>
            ) : null}

            {/* Actions Row */}
            <div className="space-y-3">
              <div className="flex items-stretch gap-3">
                <div className="min-w-0 flex-1">
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    onClick={() => void handlePreorder()}
                    disabled={preordering}
                    className={`inline-flex w-full items-center justify-center gap-3 rounded-2xl px-8 py-4 text-base font-bold text-white shadow-xl transition-all duration-300 disabled:opacity-70 ${
                      item.hasPreordered
                        ? 'bg-emerald-600 hover:-translate-y-0.5 hover:bg-emerald-500 shadow-[0_20px_40px_-20px_rgba(34,197,94,0.44)]'
                        : 'bg-violet-500 hover:-translate-y-0.5 hover:bg-violet-400 shadow-[0_20px_40px_-20px_rgba(139,92,246,0.44)]'
                    }`}
                  >
                    {preordering ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <ShoppingBag className="h-5 w-5" />
                    )}
                    {preordering ? 'Processing...' : item.hasPreordered ? '✓ Pre-ordered!' : 'Pre-order Now'}
                  </motion.button>
                </div>

                <div className="flex shrink-0 items-center gap-1 overflow-hidden rounded-2xl border border-white/12 bg-white/6 shadow-sm">
                  <button
                    onClick={() => handleVote(1)}
                    className={`flex h-full items-center justify-center px-4 transition hover:bg-white/10 ${
                      item.hasUpvoted ? 'text-emerald-400' : 'text-white/60'
                    }`}
                  >
                    <ChevronUp className="h-5 w-5" />
                  </button>
                  <span className={`text-sm font-bold tabular-nums ${score > 0 ? 'text-emerald-400' : score < 0 ? 'text-red-400' : 'text-white/80'}`}>
                    {score}
                  </span>
                  <button
                    onClick={() => handleVote(-1)}
                    className={`flex h-full items-center justify-center px-4 transition hover:bg-white/10 ${
                      item.hasDownvoted ? 'text-red-400' : 'text-white/60'
                    }`}
                  >
                    <ChevronDown className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Badges / Highlights */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {highlights.map(({ icon: Icon, label, sub, color, bg }) => (
                <div
                  key={label}
                  className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#1C2B1C] p-4 transition-all hover:shadow-md"
                >
                  <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${bg} dark:bg-white/5`}>
                    <Icon className={`h-5 w-5 ${color}`} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-bold text-white">{label}</span>
                    <span className="text-[10px] font-medium text-[var(--freshiby-text-muted)]">{sub}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Description */}
            {item.description ? (
              <div className="rounded-2xl border border-white/10 bg-[#1C2B1C] p-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1E3A2A] text-[#4ADE80]">
                    <Flame className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#FBBF24]">
                      About this request
                    </h3>
                    <p className="mt-3 text-sm leading-7 text-[var(--freshiby-text-muted)]">{item.description}</p>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Requested By */}
            <div className="rounded-2xl border border-white/10 bg-[#1C2B1C] p-5">
              <div className="flex items-center justify-between">
                <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-[#FBBF24]">
                  Requested By
                </h3>
                <button
                  type="button"
                  onClick={() => void reportRequest()}
                  className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold text-orange-500 transition hover:bg-orange-500/10"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Report
                </button>
              </div>
              <div className="flex items-center gap-4">
                <div className="relative flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/8">
                  {item.submittedBy?.image ? (
                    <Image
                      src={getOptimizedImageUrl(item.submittedBy.image, 160)}
                      fill
                      alt={item.submittedBy.name || 'User'}
                      className="object-cover"
                      sizes="56px"
                      placeholder="blur"
                      blurDataURL={getBlurDataURL('#eef3ef')}
                    />
                  ) : (
                    <Store className="h-6 w-6 text-[#4ADE80]" />
                  )}
                </div>
                <div className="flex-1">
                  <p className="text-base font-semibold text-white">
                    {item.submittedBy?.name || 'Anonymous User'}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--freshiby-text-muted)]">
                    Local shopper looking for this product.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Discussion Section */}
        <div className="mt-16 space-y-6">
          <div className="rounded-2xl border border-white/10 bg-[#1C2B1C] p-6 lg:p-8">
            <div className="flex items-center gap-2 mb-6">
              <MessageCircle className="h-5 w-5 text-[#4ADE80]" />
              <h2 className="text-2xl font-bold tracking-tight text-white">
                Discussion & Comments
              </h2>
            </div>
            
            <div className="flex gap-3 mb-8">
              <input
                value={commentText}
                onChange={(event) => setCommentText(event.target.value)}
                placeholder="Add a comment about brand, pack size, or why this request matters..."
                className="h-12 flex-1 rounded-[1.1rem] border border-white/20 bg-white/65 px-4 text-sm text-[#052614] outline-none placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/[0.03] dark:text-white dark:placeholder:text-white/28 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
              />
              <button
                type="button"
                onClick={() => void submitComment()}
                disabled={!commentText.trim() || submittingComment}
                className="rounded-[1.1rem] bg-[#22C55E] hover:bg-[#16A34A] px-6 text-sm font-bold text-white transition-colors disabled:opacity-50"
              >
                {submittingComment ? 'Posting...' : 'Post Comment'}
              </button>
            </div>

            <div className="space-y-4">
              {item.comments.length ? (
                item.comments.map((comment, index) => (
                  <div key={comment._id ?? `${comment.text}-${index}`} className="rounded-2xl border border-white/10 bg-black/20 p-5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-bold text-white">
                        {comment.user?.name || 'Freshiby user'}
                      </p>
                      <p className="text-xs text-[var(--freshiby-text-muted)]">
                        {comment.createdAt ? compactDateTime(comment.createdAt) : 'Just now'}
                      </p>
                    </div>
                    <p className="mt-3 text-sm leading-6 text-white/80">{comment.text}</p>
                  </div>
                ))
              ) : (
                <div className="rounded-[1.25rem] border border-dashed border-white/20 bg-white/5 p-6 text-center text-sm text-[var(--freshiby-text-muted)]">
                  No comments yet. Start the thread for this demand request!
                </div>
              )}
            </div>
          </div>

          <DynamicRecommendationCarousel
            title="Other Demands in Your Area"
            context="product_detail"
            productId={requestId}
            icon="SIM"
            limit={12}
          />
        </div>
      </div>
    </div>
  )
}

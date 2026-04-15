'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { Loader2, MessageSquareText, Star } from 'lucide-react'

type ReviewItem = {
  _id: string
  rating: number
  comment: string
  createdAt: string | null
  author: {
    _id: string
    name?: string
    image?: string | null
  }
}

type ReviewsResponse = {
  items: ReviewItem[]
  nextCursor: string | null
  summary?: {
    rating: number
    reviewCount: number
  }
}

function RatingStars({
  rating,
  interactive = false,
  onChange,
}: {
  rating: number
  interactive?: boolean
  onChange?: (rating: number) => void
}) {
  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: 5 }).map((_, index) => {
        const starValue = index + 1
        const active = rating >= starValue

        if (interactive) {
          return (
            <button
              key={starValue}
              type="button"
              onClick={() => onChange?.(starValue)}
              className="rounded-full p-1 transition hover:scale-105"
              aria-label={`Rate ${starValue} out of 5`}
            >
              <Star className={`h-5 w-5 ${active ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
            </button>
          )
        }

        return (
          <Star key={starValue} className={`h-4 w-4 ${active ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
        )
      })}
    </div>
  )
}

const formatReviewDate = (value: string | null) => {
  if (!value) return 'Recently'

  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(value))
  } catch {
    return 'Recently'
  }
}

export default function ProductReviewsSection({
  productId,
  productName,
  initialRating,
  initialReviewCount,
}: {
  productId: string
  productName: string
  initialRating: number
  initialReviewCount: number
}) {
  const { status } = useSession()
  const [items, setItems] = useState<ReviewItem[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formRating, setFormRating] = useState(5)
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState({
    rating: initialRating,
    reviewCount: initialReviewCount,
  })

  const fetchReviews = useCallback(
    async (cursor?: string | null, reset = false) => {
      if (reset) {
        setLoading(true)
      } else if (cursor) {
        setLoadingMore(true)
      }

      try {
        const params = new URLSearchParams({
          groceryId: productId,
          limit: '8',
        })

        if (cursor) {
          params.set('cursor', cursor)
        }

        const response = await fetch(`/api/user/reviews?${params.toString()}`, { cache: 'no-store' })
        const payload = (await response.json()) as ReviewsResponse & { message?: string }

        if (!response.ok) {
          throw new Error(payload.message || 'Unable to load reviews right now.')
        }

        setItems((prev) => (reset ? payload.items : [...prev, ...payload.items]))
        setNextCursor(payload.nextCursor ?? null)
        if (payload.summary) {
          setSummary(payload.summary)
        }
        setError(null)
      } catch (fetchError) {
        const message = fetchError instanceof Error ? fetchError.message : 'Unable to load reviews right now.'
        setError(message)
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [productId],
  )

  useEffect(() => {
    void fetchReviews(null, true)
  }, [fetchReviews])

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    setSubmitting(true)
    setError(null)

    try {
      const response = await fetch('/api/user/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groceryId: productId,
          rating: formRating,
          comment,
        }),
      })

      const payload = (await response.json()) as {
        message?: string
        summary?: { rating: number; reviewCount: number }
      }

      if (!response.ok) {
        throw new Error(payload.message || 'We could not save your review.')
      }

      if (payload.summary) {
        setSummary(payload.summary)
      }
      setComment('')
      setFormRating(5)
      await fetchReviews(null, true)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'We could not save your review.')
    } finally {
      setSubmitting(false)
    }
  }

  const averageText = useMemo(() => {
    if (!summary.reviewCount) return 'No ratings yet'
    return `${summary.rating.toFixed(1)} / 5`
  }, [summary.rating, summary.reviewCount])

  return (
    <section className="rounded-[2rem] border border-[#dce6dc] bg-white/92 p-6 shadow-[0_24px_70px_-42px_rgba(12,35,23,0.18)] dark:border-[#1a2620] dark:bg-[#0d1412]/92 sm:p-8">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-[#6f8579] dark:text-[#8ca395]">
            Ratings & Reviews
          </p>
          <h2 className="mt-3 text-2xl font-bold tracking-[-0.03em] text-[#10251b] dark:text-[#eef7f1]">
            What shoppers think about {productName}
          </h2>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <div className="rounded-[1.4rem] border border-amber-100 bg-amber-50/80 px-4 py-3 dark:border-amber-300/10 dark:bg-amber-500/10">
              <div className="flex items-center gap-3">
                <span className="text-2xl font-bold tracking-[-0.05em] text-[#10251b] dark:text-[#eef7f1]">
                  {averageText}
                </span>
                <RatingStars rating={Math.round(summary.rating)} />
              </div>
            </div>
            <div className="text-sm text-[#5f7567] dark:text-[#9bb1a5]">
              {summary.reviewCount > 0
                ? `${summary.reviewCount} shopper${summary.reviewCount === 1 ? '' : 's'} reviewed this item`
                : 'Be the first shopper to leave a rating and review.'}
            </div>
          </div>
        </div>

        <div className="w-full max-w-xl rounded-[1.6rem] border border-[#dce6dc] bg-[#f4f7f5]/90 p-5 dark:border-[#24342d] dark:bg-[#111815]/90">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#10251b] dark:text-[#eef7f1]">
            <MessageSquareText className="h-4 w-4 text-emerald-500" />
            Write a review
          </div>

          {status === 'unauthenticated' ? (
            <div className="mt-4 rounded-[1.2rem] border border-[#dce6dc] bg-white/90 p-4 text-sm text-[#5f7567] dark:border-[#24342d] dark:bg-[#0d1412] dark:text-[#9bb1a5]">
              Sign in and review this product after your delivered order.
              <Link href="/signin" className="ml-2 font-semibold text-emerald-600 dark:text-emerald-300">
                Go to sign in
              </Link>
            </div>
          ) : (
            <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#6f8579] dark:text-[#8ca395]">
                  Your rating
                </p>
                <RatingStars rating={formRating} interactive onChange={setFormRating} />
              </div>

              <div>
                <label
                  htmlFor={`review-comment-${productId}`}
                  className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-[#6f8579] dark:text-[#8ca395]"
                >
                  Your review
                </label>
                <textarea
                  id={`review-comment-${productId}`}
                  value={comment}
                  onChange={(event) => setComment(event.target.value.slice(0, 600))}
                  rows={4}
                  placeholder="Tell other shoppers what stood out: freshness, taste, packaging, or delivery quality."
                  className="w-full rounded-[1.2rem] border border-[#dce6dc] bg-white px-4 py-3 text-sm text-[#10251b] outline-none transition focus:border-emerald-300 focus:ring-2 focus:ring-emerald-200 dark:border-[#24342d] dark:bg-[#0d1412] dark:text-[#eef7f1] dark:focus:border-emerald-400/30 dark:focus:ring-emerald-500/20"
                />
                <p className="mt-2 text-right text-xs text-[#7a8f83] dark:text-[#8ca395]">{comment.length}/600</p>
              </div>

              {error ? (
                <div className="rounded-[1rem] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-300">
                  {error}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#163a28] px-5 py-3 text-sm font-semibold text-white shadow-[0_20px_34px_-24px_rgba(22,58,40,0.55)] transition hover:bg-[#1b4a32] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {submitting ? 'Saving review...' : 'Publish review'}
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="mt-8 border-t border-[#e4ece5] pt-8 dark:border-white/10">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-[#6f8579] dark:text-[#8ca395]">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-[1.4rem] border border-dashed border-[#d8e2da] bg-[#f8fbf8] px-6 py-10 text-center dark:border-white/10 dark:bg-white/[0.03]">
            <p className="text-base font-semibold text-[#10251b] dark:text-[#eef7f1]">No reviews yet</p>
            <p className="mt-2 text-sm text-[#5f7567] dark:text-[#9bb1a5]">
              This product is still waiting for its first detailed shopper review.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <article
                key={item._id}
                className="rounded-[1.4rem] border border-[#dce6dc] bg-[#f7faf7]/92 p-5 dark:border-[#24342d] dark:bg-[#101714]/92"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-[#dfe9e1] text-sm font-semibold text-[#163a28] dark:bg-[#17221d] dark:text-[#d8efe1]">
                      {item.author.image ? (
                        <Image
                          src={item.author.image}
                          alt={item.author.name || 'Reviewer'}
                          fill
                          className="object-cover"
                          sizes="44px"
                        />
                      ) : (
                        <span>{(item.author.name?.[0] || 'Q').toUpperCase()}</span>
                      )}
                    </div>
                    <div>
                      <p className="font-semibold text-[#10251b] dark:text-[#eef7f1]">
                        {item.author.name || 'Freshiby shopper'}
                      </p>
                      <p className="text-xs text-[#6f8579] dark:text-[#8ca395]">{formatReviewDate(item.createdAt)}</p>
                    </div>
                  </div>

                  <div className="rounded-full bg-white px-3 py-1.5 shadow-sm dark:bg-[#0d1412]">
                    <RatingStars rating={item.rating} />
                  </div>
                </div>

                {item.comment ? (
                  <p className="mt-4 text-sm leading-7 text-[#476154] dark:text-[#c3d3c9]">{item.comment}</p>
                ) : (
                  <p className="mt-4 text-sm italic text-[#6f8579] dark:text-[#8ca395]">
                    Rated this product without a written review.
                  </p>
                )}
              </article>
            ))}

            {nextCursor ? (
              <button
                type="button"
                onClick={() => void fetchReviews(nextCursor)}
                disabled={loadingMore}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#d6e1d8] px-5 py-3 text-sm font-semibold text-[#163a28] transition hover:bg-[#f4f7f5] disabled:cursor-not-allowed disabled:opacity-70 dark:border-[#24342d] dark:text-[#d8efe1] dark:hover:bg-white/[0.04]"
              >
                {loadingMore ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {loadingMore ? 'Loading more...' : 'Load more reviews'}
              </button>
            ) : null}
          </div>
        )}
      </div>
    </section>
  )
}

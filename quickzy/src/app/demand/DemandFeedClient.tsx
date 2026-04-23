'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Flame,
  ImagePlus,
  Loader2,
  MapPin,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react'
import toast from 'react-hot-toast'

import DemandRequestCard from '@/components/DemandRequestCard'

type DemandRequest = {
  _id: string
  productName: string
  category: string
  description?: string
  area?: string
  city: string
  status: 'open' | 'trending' | 'high_demand' | 'fulfilled'
  upvoteCount: number
  downvoteCount: number
  preorderCount: number
  commentCount?: number
  score: number
  hasUpvoted?: boolean
  hasDownvoted?: boolean
  hasPreordered?: boolean
  hasLockedPreorder?: boolean
  createdAt: string
  priceRange?: { min?: number; max?: number }
  photoUrl?: string
  imageUrls?: string[]
  fulfilledProductId?: string
}

type TrendingItem = {
  _id: string
  productName: string
  category: string
  city: string
  area?: string
  upvoteCount: number
  preorderCount?: number
  score?: number
}

type LeaderboardPreview = {
  topRequests?: Array<{
    rank: number
    _id: string
    productName: string
    city: string
    area?: string
    score: number
    preorderCount: number
  }>
  topUsers?: Array<{
    rank: number
    userId: string
    name: string
    walletBalance: number
    fulfilledRequests: number
    totalUpvotes: number
  }>
}

const CATEGORIES = [
  'Fruits & Vegetables',
  'Dairy & Eggs',
  'Rice, Flour & Grains',
  'Snacks & Cookies',
  'Spices & Condiments',
  'Beverages & Juices',
  'Personal Care',
  'Household Essentials',
  'Instant & Ready-to-Eat',
  'Baby & Pet Care',
]

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-5 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value)

export default function DemandFeedClient() {
  const [items, setItems] = useState<DemandRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [trending, setTrending] = useState<TrendingItem[]>([])
  const [leaderboard, setLeaderboard] = useState<LeaderboardPreview | null>(null)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState('')
  const [cityScope, setCityScope] = useState('')
  const [areaScope, setAreaScope] = useState('')
  const [sort, setSort] = useState<'trending' | 'most_wanted' | 'newest'>('trending')
  const [showFilters, setShowFilters] = useState(false)
  const [showSubmit, setShowSubmit] = useState(false)

  const [submitForm, setSubmitForm] = useState({
    productName: '',
    category: 'Fruits & Vegetables',
    description: '',
    city: '',
    area: '',
    priceRangeMin: '',
    priceRangeMax: '',
  })
  const [submitImages, setSubmitImages] = useState<File[]>([])
  const [submitImagePreviews, setSubmitImagePreviews] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)

  const loadFeed = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), limit: '10', sort })
      if (category) params.set('category', category)
      if (status) params.set('status', status)
      if (query.trim()) params.set('query', query.trim())
      if (cityScope.trim()) params.set('city', cityScope.trim())
      if (areaScope.trim()) params.set('area', areaScope.trim())

      const res = await fetch(`/api/demand/feed?${params}`, { cache: 'no-store', credentials: 'include' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Failed to load feed')
      setItems(data.items || [])
      setTotalPages(data.pages || 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load FreshPulse feed')
    } finally {
      setLoading(false)
    }
  }, [page, category, status, query, sort, cityScope, areaScope])

  const loadSideRail = useCallback(async () => {
    try {
      const params = new URLSearchParams()
      if (cityScope.trim()) params.set('city', cityScope.trim())
      if (areaScope.trim()) params.set('area', areaScope.trim())

      const queryString = params.toString()
      const suffix = queryString ? `?${queryString}` : ''

      const [trendingRes, leaderboardRes] = await Promise.all([
        fetch(`/api/demand/trending${suffix}`, { cache: 'no-store' }),
        fetch(`/api/demand/leaderboard${suffix}`, { cache: 'no-store' }),
      ])

      const [trendingData, leaderboardData] = await Promise.all([
        trendingRes.json().catch(() => null),
        leaderboardRes.json().catch(() => null),
      ])

      if (trendingRes.ok) setTrending(trendingData?.items || [])
      if (leaderboardRes.ok) setLeaderboard(leaderboardData)
    } catch {
      return
    }
  }, [cityScope, areaScope])

  useEffect(() => {
    void loadFeed()
  }, [loadFeed])

  useEffect(() => {
    void loadSideRail()
  }, [loadSideRail])

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).slice(0, 6 - submitImages.length)
    if (!files.length) return

    const nextFiles = [...submitImages, ...files].slice(0, 6)
    const nextPreviews = [...submitImagePreviews, ...files.map((file) => URL.createObjectURL(file))].slice(0, 6)

    setSubmitImages(nextFiles)
    setSubmitImagePreviews(nextPreviews)
  }

  const removeSubmitImage = (index: number) => {
    const preview = submitImagePreviews[index]
    if (preview) URL.revokeObjectURL(preview)

    setSubmitImages((current) => current.filter((_, currentIndex) => currentIndex !== index))
    setSubmitImagePreviews((current) => current.filter((_, currentIndex) => currentIndex !== index))
  }

  const resetSubmitForm = () => {
    submitImagePreviews.forEach((preview) => URL.revokeObjectURL(preview))
    setSubmitImages([])
    setSubmitImagePreviews([])
    setSubmitForm({
      productName: '',
      category: 'Fruits & Vegetables',
      description: '',
      city: '',
      area: '',
      priceRangeMin: '',
      priceRangeMax: '',
    })
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (submitting) return

    setSubmitting(true)
    try {
      const formData = new FormData()
      formData.append('productName', submitForm.productName)
      formData.append('category', submitForm.category)
      formData.append('description', submitForm.description)
      formData.append('city', submitForm.city)
      formData.append('area', submitForm.area)
      formData.append('priceRangeMin', submitForm.priceRangeMin)
      formData.append('priceRangeMax', submitForm.priceRangeMax)
      submitImages.forEach((file) => formData.append('images', file))

      const res = await fetch('/api/demand/request', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Failed to submit request')

      toast.success('Demand request submitted')
      setShowSubmit(false)
      resetSubmitForm()
      setPage(1)
      void loadFeed()
      void loadSideRail()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to submit request')
    } finally {
      setSubmitting(false)
    }
  }

  const topSignals = useMemo(() => trending.slice(0, 5), [trending])
  const scopeLabel = areaScope.trim()
    ? `${areaScope.trim()}, ${cityScope.trim() || 'your city'}`
    : cityScope.trim() || 'all nearby zones'
  const leaderboardHref = useMemo(() => {
    const params = new URLSearchParams()
    if (cityScope.trim()) params.set('city', cityScope.trim())
    if (areaScope.trim()) params.set('area', areaScope.trim())
    const queryString = params.toString()
    return queryString ? `/demand/leaderboard?${queryString}` : '/demand/leaderboard'
  }, [cityScope, areaScope])

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.14),transparent_24%),linear-gradient(180deg,#eef8f2_0%,#f4faf7_52%,#edf7f1_100%)] px-4 pb-16 pt-24 dark:bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.16),transparent_20%),linear-gradient(180deg,#07110d_0%,#0b1612_52%,#09110d_100%)] sm:px-6 sm:pt-28">
      <div className="mx-auto max-w-7xl space-y-8">
        <motion.header
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]"
        >
          <div className={`${cardClass} overflow-hidden p-6 sm:p-8`}>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-300/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700 dark:border-emerald-400/15 dark:text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              FreshPulse
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3 text-sm font-semibold">
              <Link
                href="/demand"
                className="rounded-full bg-[#102019] px-4 py-2 text-emerald-100 shadow-[0_14px_30px_-22px_rgba(16,185,129,0.55)] dark:bg-white/10 dark:text-white"
              >
                Pulse Feed
              </Link>
              <Link
                href={leaderboardHref}
                className="rounded-full border border-white/30 bg-white/60 px-4 py-2 text-[#335044] transition hover:bg-white/80 dark:border-white/10 dark:bg-white/5 dark:text-white/70 dark:hover:bg-white/10"
              >
                Leaderboard
              </Link>
            </div>

            <h1 className="mt-6 max-w-4xl text-4xl font-extrabold leading-[1] tracking-[-0.055em] text-[#052614] dark:text-white sm:text-[3.6rem]">
              Demand intelligence that actually feels alive.
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-[#335044] dark:text-white/60">
              Request products, attach images, follow local momentum, and move high-intent items into refundable lock-in
              checkout once the signal is strong enough.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                onClick={() => setShowSubmit(true)}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-green-500 px-5 py-3 text-sm font-semibold text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] transition hover:-translate-y-0.5"
              >
                <Plus className="h-4 w-4" />
                Request a product
              </button>
              <button
                onClick={() => setShowFilters((prev) => !prev)}
                className={`inline-flex items-center gap-2 rounded-full border px-5 py-3 text-sm font-semibold transition ${
                  showFilters
                    ? 'border-emerald-300/30 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/20 dark:text-emerald-300'
                    : 'border-white/35 bg-white/60 text-[#335044] hover:bg-white/80 dark:border-white/10 dark:bg-white/5 dark:text-white/60'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                Filters
              </button>
            </div>
          </div>

          <div className={`${cardClass} flex flex-col justify-between`}>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
                Local Scope
              </p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">
                Trending in {scopeLabel}
              </h2>
              <p className="mt-2 text-sm leading-6 text-[#335044] dark:text-white/55">
                Narrow the feed to a city or area to surface more relevant items and leaderboards.
              </p>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <input
                value={cityScope}
                onChange={(event) => {
                  setCityScope(event.target.value)
                  setPage(1)
                }}
                placeholder="City"
                className="rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/30"
              />
              <input
                value={areaScope}
                onChange={(event) => {
                  setAreaScope(event.target.value)
                  setPage(1)
                }}
                placeholder="Area / colony"
                className="rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/30"
              />
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {[
                { label: 'Open pulse items', value: items.length },
                { label: 'Top scoped signals', value: topSignals.length },
                { label: 'Request images', value: submitImages.length || 6 },
              ].map((entry) => (
                <div key={entry.label} className="rounded-[1.25rem] border border-white/30 bg-white/45 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/40">
                    {entry.label}
                  </p>
                  <p className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                    {entry.value}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </motion.header>

        <AnimatePresence>
          {showFilters ? (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className={`${cardClass} grid gap-4 md:grid-cols-5`}>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                    Search
                  </label>
                  <input
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value)
                      setPage(1)
                    }}
                    placeholder="Search requests..."
                    className="w-full rounded-xl border border-white/30 bg-white/70 px-3 py-2.5 text-sm text-[#052614] dark:border-white/10 dark:bg-white/5 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value)
                      setPage(1)
                    }}
                    className="w-full rounded-xl border border-white/30 bg-white/70 px-3 py-2.5 text-sm text-[#052614] dark:border-white/10 dark:bg-white/5 dark:text-white"
                  >
                    <option value="">All categories</option>
                    {CATEGORIES.map((current) => (
                      <option key={current} value={current}>
                        {current}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value)
                      setPage(1)
                    }}
                    className="w-full rounded-xl border border-white/30 bg-white/70 px-3 py-2.5 text-sm text-[#052614] dark:border-white/10 dark:bg-white/5 dark:text-white"
                  >
                    <option value="">All statuses</option>
                    <option value="open">Open</option>
                    <option value="trending">Trending</option>
                    <option value="high_demand">High demand</option>
                    <option value="fulfilled">Fulfilled</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                    Sort
                  </label>
                  <select
                    value={sort}
                    onChange={(e) => {
                      setSort(e.target.value as 'trending' | 'most_wanted' | 'newest')
                      setPage(1)
                    }}
                    className="w-full rounded-xl border border-white/30 bg-white/70 px-3 py-2.5 text-sm text-[#052614] dark:border-white/10 dark:bg-white/5 dark:text-white"
                  >
                    <option value="trending">Trending</option>
                    <option value="most_wanted">Most wanted</option>
                    <option value="newest">Newest</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    onClick={() => {
                      setCategory('')
                      setStatus('')
                      setQuery('')
                      setSort('trending')
                      setCityScope('')
                      setAreaScope('')
                      setPage(1)
                    }}
                    className="w-full rounded-xl border border-white/30 bg-white/70 px-3 py-2.5 text-sm font-semibold text-[#335044] transition hover:bg-white/85 dark:border-white/10 dark:bg-white/5 dark:text-white/70 dark:hover:bg-white/10"
                  >
                    Reset filters
                  </button>
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <div className="grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
          <section className="space-y-6">
            {loading ? (
              <div className={`${cardClass} flex items-center justify-center py-20`}>
                <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
              </div>
            ) : items.length === 0 ? (
              <div className={`${cardClass} py-16 text-center`}>
                <p className="text-lg font-semibold text-[#335044] dark:text-white/60">No FreshPulse requests yet.</p>
                <p className="mt-2 text-sm text-[#6b8176] dark:text-white/40">
                  Adjust the scope or be the first to post what your area wants.
                </p>
              </div>
            ) : (
              <div className="grid gap-5 lg:grid-cols-2">
                {items.map((item) => (
                  <DemandRequestCard key={item._id} item={item} />
                ))}
              </div>
            )}

            {totalPages > 1 ? (
              <div className="flex items-center justify-center gap-3">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                  className="rounded-xl border border-white/30 bg-white/60 px-4 py-2 text-sm font-semibold text-[#335044] transition hover:bg-white/80 disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-white/60"
                >
                  Previous
                </button>
                <span className="text-sm font-semibold text-[#335044] dark:text-white/60">
                  Page {page} of {totalPages}
                </span>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((current) => current + 1)}
                  className="rounded-xl border border-white/30 bg-white/60 px-4 py-2 text-sm font-semibold text-[#335044] transition hover:bg-white/80 disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-white/60"
                >
                  Next
                </button>
              </div>
            ) : null}
          </section>

          <aside className="space-y-6">
            <section className={cardClass}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                    Trending Now
                  </p>
                  <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">
                    Most wanted in {scopeLabel}
                  </h2>
                </div>
                <TrendingUp className="h-5 w-5 text-orange-500" />
              </div>

              <div className="mt-5 space-y-3">
                {topSignals.length ? (
                  topSignals.map((item, index) => (
                    <Link
                      key={item._id}
                      href={`/demand/${item._id}`}
                      className="block rounded-[1.35rem] border border-white/30 bg-white/45 p-4 transition hover:-translate-y-0.5 hover:bg-white/60 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.05]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-orange-700 dark:text-orange-200">
                            #{index + 1}
                          </p>
                          <p className="mt-2 text-base font-bold text-[#052614] dark:text-white">{item.productName}</p>
                          <p className="mt-1 text-xs text-[#6b8176] dark:text-white/40">
                            {item.area ? `${item.area}, ${item.city}` : item.city}
                          </p>
                        </div>
                        <div className="text-right text-xs font-semibold text-orange-700 dark:text-orange-200">
                          <p>{item.upvoteCount} votes</p>
                          <p className="mt-1">{item.preorderCount ?? 0} lock-ins</p>
                        </div>
                      </div>
                    </Link>
                  ))
                ) : (
                  <div className="rounded-[1.35rem] border border-dashed border-white/30 bg-white/30 p-5 text-sm text-[#335044] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/45">
                    No trending signals for this scope yet.
                  </div>
                )}
              </div>
            </section>

            <section className={cardClass}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                    Leaderboard Preview
                  </p>
                  <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">
                    Leaders in this scope
                  </h2>
                </div>
                <Trophy className="h-5 w-5 text-amber-500" />
              </div>

              <div className="mt-5 space-y-3">
                {(leaderboard?.topUsers ?? []).slice(0, 4).map((entry) => (
                  <div key={entry.userId} className="rounded-[1.35rem] border border-white/30 bg-white/45 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#052614] dark:text-white">
                          #{entry.rank} {entry.name}
                        </p>
                        <p className="mt-1 text-xs text-[#6b8176] dark:text-white/40">
                          {entry.fulfilledRequests} fulfilled • {entry.totalUpvotes} upvotes earned
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-200">
                        {money(entry.walletBalance)}
                      </span>
                    </div>
                  </div>
                ))}

                {(leaderboard?.topUsers ?? []).length === 0 ? (
                  <div className="rounded-[1.35rem] border border-dashed border-white/30 bg-white/30 p-5 text-sm text-[#335044] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/45">
                    Leaderboard data will appear once this scope has enough activity.
                  </div>
                ) : null}
              </div>

              <Link
                href={leaderboardHref}
                className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300"
              >
                Open full leaderboard
                <TrendingUp className="h-4 w-4" />
              </Link>
            </section>

            <section className={cardClass}>
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-red-500" />
                <p className="text-sm font-bold text-[#052614] dark:text-white">Lock-in fee flow</p>
              </div>
              <p className="mt-3 text-sm leading-6 text-[#335044] dark:text-white/55">
                High-intent shoppers can move from simple interest to a refundable paid lock-in checkout. That gives
                stores a stronger demand signal than votes alone.
              </p>
            </section>
          </aside>
        </div>
      </div>

      <AnimatePresence>
        {showSubmit ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/50 backdrop-blur-sm"
            onClick={() => setShowSubmit(false)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="relative mx-4 w-full max-w-2xl rounded-[2rem] border border-white/20 bg-white/95 p-8 shadow-2xl backdrop-blur-2xl dark:border-white/10 dark:bg-[#0c1912]/95"
            >
              <button
                onClick={() => setShowSubmit(false)}
                className="absolute right-5 top-5 text-[#6b8176] hover:text-[#052614] dark:text-white/40 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>

              <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                Request a product
              </h2>
              <p className="mt-2 text-sm text-[#335044] dark:text-white/60">
                Add product context, optional images, and the area where people want it most.
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">Product name *</label>
                    <input
                      required
                      value={submitForm.productName}
                      onChange={(e) => setSubmitForm((current) => ({ ...current, productName: e.target.value }))}
                      placeholder="e.g. Organic Almond Milk"
                      className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/30"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">Category *</label>
                    <select
                      value={submitForm.category}
                      onChange={(e) => setSubmitForm((current) => ({ ...current, category: e.target.value }))}
                      className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] dark:border-white/10 dark:bg-white/5 dark:text-white"
                    >
                      {CATEGORIES.map((current) => (
                        <option key={current} value={current}>
                          {current}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">City *</label>
                    <input
                      required
                      value={submitForm.city}
                      onChange={(e) => setSubmitForm((current) => ({ ...current, city: e.target.value }))}
                      placeholder="e.g. Gwalior"
                      className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/30"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">Area / colony</label>
                    <input
                      value={submitForm.area}
                      onChange={(e) => setSubmitForm((current) => ({ ...current, area: e.target.value }))}
                      placeholder="e.g. MITS Road"
                      className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/30"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">Price from</label>
                    <input
                      type="number"
                      min={0}
                      value={submitForm.priceRangeMin}
                      onChange={(e) => setSubmitForm((current) => ({ ...current, priceRangeMin: e.target.value }))}
                      placeholder={money(80)}
                      className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/30"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">Price to</label>
                    <input
                      type="number"
                      min={0}
                      value={submitForm.priceRangeMax}
                      onChange={(e) => setSubmitForm((current) => ({ ...current, priceRangeMax: e.target.value }))}
                      placeholder={money(140)}
                      className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/30"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">Description</label>
                  <textarea
                    value={submitForm.description}
                    onChange={(e) => setSubmitForm((current) => ({ ...current, description: e.target.value }))}
                    placeholder="Why people want it, which brand or pack size matters, and what would make you lock it in."
                    rows={4}
                    className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/30"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                    Optional images (up to 6)
                  </label>
                  <div className="flex flex-wrap gap-3">
                    {submitImagePreviews.map((preview, index) => (
                      <div key={`${preview}-${index}`} className="group relative h-24 w-24 overflow-hidden rounded-xl border border-white/20 bg-white/40 dark:border-white/10 dark:bg-white/5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={preview} alt="" className="h-full w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removeSubmitImage(index)}
                          className="absolute right-2 top-2 rounded-full bg-black/55 p-1 text-white opacity-0 transition group-hover:opacity-100"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}

                    {submitImages.length < 6 ? (
                      <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-white/30 text-[#6b8176] transition hover:border-emerald-400 hover:text-emerald-600 dark:border-white/10 dark:text-white/30">
                        <Upload className="h-5 w-5" />
                        <span className="text-[11px] font-semibold uppercase tracking-[0.16em]">Add</span>
                        <input type="file" accept="image/*" multiple className="hidden" onChange={handleImageChange} />
                      </label>
                    ) : null}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 py-3.5 text-sm font-semibold text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] transition hover:-translate-y-0.5 disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : 'Submit request'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

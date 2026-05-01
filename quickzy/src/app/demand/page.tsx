'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  Filter,
  Flame,
  Loader2,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useSession } from 'next-auth/react'
import Nav from '@/components/Nav'
import DgpLeaderboard from '@/components/DgpLeaderboard'

const cardClass =
  'relative overflow-hidden rounded-[1.75rem] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(28,43,28,0.96)_0%,rgba(15,26,15,0.98)_100%)] p-5 shadow-[0_24px_70px_-56px_rgba(0,0,0,0.45)] backdrop-blur-2xl'

type DemandItem = {
  _id: string
  productName: string
  category: string
  description?: string
  priceRangeMin?: number
  priceRangeMax?: number
  city?: string
  area?: string
  upvoteCount: number
  downvoteCount?: number
  commentCount?: number
  preorderCount?: number
  status: 'open' | 'fulfilled' | 'closed'
  createdAt: string
  photoUrl?: string
  imageUrls?: string[]
  user?: { _id: string; name: string; image?: string }
}

const SORT_OPTIONS = [
  { key: 'newest', label: 'Newest', icon: Clock },
  { key: 'trending', label: 'Trending', icon: Flame },
  { key: 'upvotes', label: 'Most Upvoted', icon: TrendingUp },
] as const

const CATEGORIES = [
  'All',
  'Fruits & Vegetables',
  'Dairy & Eggs',
  'Meat & Seafood',
  'Bakery & Bread',
  'Beverages',
  'Snacks & Chips',
  'Rice, Atta & Dal',
  'Oil & Ghee',
  'Masala & Spices',
] as const

export default function DemandFeedPage() {
  const [requests, setRequests] = useState<DemandItem[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [sort, setSort] = useState<string>('newest')
  const [category, setCategory] = useState('All')
  const [cityFilter, setCityFilter] = useState('')
  const [areaFilter, setAreaFilter] = useState('')
  const [votedMap, setVotedMap] = useState<Record<string, 'up' | 'down' | null>>({})
  const [votingId, setVotingId] = useState<string | null>(null)
  
  const { data: session } = useSession()
  const navUser = session?.user ? { 
    ...session.user, 
    _id: session.user.id,
    role: session.user.role as any /* eslint-disable-line @typescript-eslint/no-explicit-any */
  } : null

  const loadFeed = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '12',
        sort,
      })
      if (category !== 'All') params.set('category', category)
      if (cityFilter.trim()) params.set('city', cityFilter.trim())
      if (areaFilter.trim()) params.set('area', areaFilter.trim())

      const res = await fetch(`/api/demand/request?${params}`, { credentials: 'include' })
      const data = await res.json()
      if (res.ok) {
        const items: DemandItem[] = data.requests ?? []
        setRequests(items)
        setTotalPages(data.totalPages ?? 1)

        // Load user vote states for all visible items
        if (session?.user?.id && items.length > 0) {
          const voteStates: Record<string, 'up' | 'down' | null> = {}
          await Promise.allSettled(
            items.map(async (item) => {
              try {
                const vr = await fetch(`/api/demand/${item._id}/upvote`, { credentials: 'include' })
                if (vr.ok) {
                  const vd = await vr.json()
                  voteStates[item._id] = vd.upvoted ? 'up' : vd.downvoted ? 'down' : null
                  // Also sync the counts from the vote endpoint (single source of truth)
                  if (vd.upvoteCount !== undefined) {
                    item.upvoteCount = vd.upvoteCount
                    item.downvoteCount = vd.downvoteCount ?? 0
                  }
                }
              } catch { /* ignore */ }
            }),
          )
          setVotedMap(voteStates)
          // Re-set requests with synced counts
          setRequests([...items])
        }
      }
    } catch {
      toast.error('Failed to load demand feed')
    } finally {
      setLoading(false)
    }
  }, [page, sort, category, cityFilter, areaFilter, session?.user?.id])

  useEffect(() => {
    void loadFeed()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadFeed])

  // ── Socket.io real-time vote updates ─────────────────────────────
  useEffect(() => {
    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_SERVER
    if (!socketUrl) return

    let socket: any = null

    import('socket.io-client').then(({ io }) => {
      socket = io(socketUrl, { transports: ['websocket', 'polling'] })

      // Live vote count broadcast — update feed items in real-time
      socket.on('demand:vote:updated', (data: {
        requestId: string
        upvoteCount: number
        downvoteCount: number
        score: number
      }) => {
        setRequests((prev) =>
          prev.map((r) =>
            r._id === data.requestId
              ? { ...r, upvoteCount: data.upvoteCount, downvoteCount: data.downvoteCount }
              : r,
          ),
        )
      })

      // PULSE cluster formation alert
      socket.on('pulse:cluster:formed', (data: { categoryPath: string; signals: number; city: string }) => {
        const name = data.categoryPath.replace('grocery/', '').replace(/-/g, ' ')
        toast.success(`🔥 ${name} cluster formed in ${data.city} (${data.signals} signals!)`, { duration: 5000 })
      })
    }).catch(() => {})

    return () => {
      if (socket) socket.disconnect()
    }
  }, [])

  const handleVote = async (requestId: string, value: 1 | -1) => {
    if (votingId) return // prevent rapid clicks
    setVotingId(requestId)

    // ── Optimistic UI: update immediately ────────────────────────────
    const prevRequests = [...requests]
    const prevVotedMap = { ...votedMap }
    const currentVote = votedMap[requestId] ?? null
    const targetItem = requests.find((r) => r._id === requestId)
    if (!targetItem) { setVotingId(null); return }

    const isToggleOff = (value === 1 && currentVote === 'up') || (value === -1 && currentVote === 'down')
    const isSwitch = currentVote && !isToggleOff

    setRequests((prev) =>
      prev.map((r) => {
        if (r._id !== requestId) return r
        let up = r.upvoteCount ?? 0
        let down = r.downvoteCount ?? 0

        if (isToggleOff) {
          if (value === 1) up = Math.max(0, up - 1)
          else down = Math.max(0, down - 1)
        } else if (isSwitch) {
          if (value === 1) { up += 1; down = Math.max(0, down - 1) }
          else { down += 1; up = Math.max(0, up - 1) }
        } else {
          if (value === 1) up += 1
          else down += 1
        }
        return { ...r, upvoteCount: up, downvoteCount: down }
      }),
    )
    setVotedMap((prev) => ({
      ...prev,
      [requestId]: isToggleOff ? null : value === 1 ? 'up' : 'down',
    }))

    // ── Server request ───────────────────────────────────────────────
    try {
      const res = await fetch(`/api/demand/${requestId}/upvote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ value }),
      })
      const data = await res.json()

      if (res.ok) {
        // Server confirmed — sync exact counts
        setRequests((prev) =>
          prev.map((r) =>
            r._id === requestId
              ? { ...r, upvoteCount: data.upvoteCount ?? r.upvoteCount, downvoteCount: data.downvoteCount ?? r.downvoteCount }
              : r,
          ),
        )
        setVotedMap((prev) => ({
          ...prev,
          [requestId]: data.upvoted ? 'up' : data.downvoted ? 'down' : null,
        }))
        if (data.creditsEarned) toast.success(`+${data.creditsEarned} credits earned!`)
        if (data.dgpAwarded) toast.success(`+${data.dgpAwarded} DGP earned!`, { icon: '🧬' })
      } else if (res.status === 429) {
        // Rate limited — rollback optimistic update
        setRequests(prevRequests)
        setVotedMap(prevVotedMap)
        toast.error('Too many votes — slow down!')
      } else if (res.status === 409) {
        // Duplicate / lock conflict — rollback
        setRequests(prevRequests)
        setVotedMap(prevVotedMap)
      } else {
        // Other error — rollback
        setRequests(prevRequests)
        setVotedMap(prevVotedMap)
        toast.error(data.message || 'Failed to vote')
      }
    } catch {
      // Network failure — rollback optimistic update
      setRequests(prevRequests)
      setVotedMap(prevVotedMap)
      toast.error('Network error — vote not saved')
    } finally {
      setVotingId(null)
    }
  }

  const timeAgo = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime()
    const mins = Math.floor(diff / 60000)
    if (mins < 60) return `${mins}m ago`
    const hrs = Math.floor(mins / 60)
    if (hrs < 24) return `${hrs}h ago`
    const days = Math.floor(hrs / 24)
    return `${days}d ago`
  }

  const getImage = (item: DemandItem) => {
    if (item.imageUrls?.length) return item.imageUrls[0]
    if (item.photoUrl) return item.photoUrl
    // Generate a placeholder with product name
    return `https://placehold.co/600x400/1a2e1a/22c55e?text=${encodeURIComponent(item.productName.slice(0, 20))}`
  }

  return (
    <>
      <Nav user={navUser} />
      <div className="freshiby-luxe-page min-h-screen px-4 pb-20 pt-24 sm:px-6">
        {/* Ambient */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-32 top-[-100px] h-[480px] w-[480px] rounded-full bg-gradient-to-br from-emerald-500/20 via-green-400/10 to-transparent blur-3xl" />
        <div className="absolute -right-40 top-20 h-[500px] w-[500px] rounded-full bg-gradient-to-br from-violet-500/15 via-fuchsia-400/8 to-transparent blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-3xl space-y-6">
        {/* Header */}
        <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/6 px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-white shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" />
            Dashboard
          </Link>

          <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 shadow-[0_18px_40px_-20px_rgba(34,197,94,0.5)]">
                <TrendingUp className="h-7 w-7 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-white sm:text-4xl">
                  FreshPulse
                </h1>
                <p className="mt-1 text-sm text-[var(--freshiby-text-muted)]">
                  Community-driven demand — upvote, comment & pre-order
                </p>
              </div>
            </div>

            <Link
              href="/demand/submit"
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-600 px-5 py-3 text-sm font-bold text-white shadow-[0_18px_40px_-20px_rgba(139,92,246,0.5)] transition hover:-translate-y-0.5"
            >
              <Plus className="h-5 w-5" />
              Request a Product
            </Link>
          </div>
        </motion.header>

        {/* Search & Filters */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="space-y-3"
        >
          {/* City / Area Search */}
          <div className={`${cardClass} !p-4`}>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <MapPin className="absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
                <input
                  type="text"
                  placeholder="Search by city..."
                  value={cityFilter}
                  onChange={(e) => { setCityFilter(e.target.value); setPage(1) }}
                  className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 pl-9 pr-3 text-xs font-semibold text-white placeholder-white/25 outline-none transition focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
                <input
                  type="text"
                  placeholder="Search by area..."
                  value={areaFilter}
                  onChange={(e) => { setAreaFilter(e.target.value); setPage(1) }}
                  className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 pl-9 pr-3 text-xs font-semibold text-white placeholder-white/25 outline-none transition focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>
            {(cityFilter || areaFilter) && (
              <div className="mt-2 flex items-center gap-2">
                <span className="text-[10px] text-white/30">Filtering:</span>
                {cityFilter && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    <MapPin className="h-2.5 w-2.5" />
                    {cityFilter}
                    <button onClick={() => setCityFilter('')} className="ml-0.5 text-emerald-300/60 hover:text-white">×</button>
                  </span>
                )}
                {areaFilter && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                    <Search className="h-2.5 w-2.5" />
                    {areaFilter}
                    <button onClick={() => setAreaFilter('')} className="ml-0.5 text-violet-300/60 hover:text-white">×</button>
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex gap-2">
            {SORT_OPTIONS.map((opt) => {
              const Icon = opt.icon
              return (
                <button
                  key={opt.key}
                  onClick={() => { setSort(opt.key); setPage(1) }}
                  className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    sort === opt.key
                      ? 'bg-emerald-500 text-white shadow-[0_12px_28px_-14px_rgba(34,197,94,0.5)]'
                      : 'border border-white/10 bg-white/5 text-white/50 hover:bg-white/10'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {opt.label}
                </button>
              )
            })}
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => { setCategory(cat); setPage(1) }}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  category === cat
                    ? 'bg-white/15 text-white'
                    : 'text-white/30 hover:text-white/50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </motion.div>

        {/* Feed */}
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          </div>
        ) : requests.length === 0 ? (
          <div className={`${cardClass} text-center py-16`}>
            <Search className="mx-auto h-10 w-10 text-white/20" />
            <h3 className="mt-4 text-lg font-bold text-white/60">No demand requests yet</h3>
            <p className="mt-2 text-sm text-white/30">
              Be the first to request a product!
            </p>
            <Link
              href="/demand/submit"
              className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-600 px-5 py-3 text-sm font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              Submit Request
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            <AnimatePresence>
              {requests.map((item, idx) => {
                const voteState = votedMap[item._id] ?? null
                const image = getImage(item)
                const score = (item.upvoteCount ?? 0) - (item.downvoteCount ?? 0)

                return (
                  <motion.div
                    key={item._id}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.03 }}
                    className={`${cardClass} group transition hover:-translate-y-0.5`}
                  >
                    <div className="flex gap-4">
                      {/* Vote Column */}
                      <div className="flex flex-col items-center gap-0.5 pt-1">
                        <button
                          onClick={() => void handleVote(item._id, 1)}
                          disabled={votingId === item._id}
                          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                            voteState === 'up'
                              ? 'bg-emerald-500 text-white shadow-[0_6px_16px_-8px_rgba(34,197,94,0.5)]'
                              : 'bg-white/5 text-white/30 hover:bg-white/10 hover:text-emerald-400'
                          }`}
                          title="Upvote"
                        >
                          <ChevronUp className="h-5 w-5" />
                        </button>

                        <span className={`text-sm font-extrabold tabular-nums ${
                          score > 0 ? 'text-emerald-400' : score < 0 ? 'text-red-400' : 'text-white/40'
                        }`}>
                          {score}
                        </span>

                        <button
                          onClick={() => void handleVote(item._id, -1)}
                          disabled={votingId === item._id}
                          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                            voteState === 'down'
                              ? 'bg-red-500 text-white shadow-[0_6px_16px_-8px_rgba(239,68,68,0.5)]'
                              : 'bg-white/5 text-white/30 hover:bg-white/10 hover:text-red-400'
                          }`}
                          title="Downvote"
                        >
                          <ChevronDown className="h-5 w-5" />
                        </button>
                      </div>

                      {/* Content */}
                      <div className="min-w-0 flex-1">
                        <Link href={`/demand/${item._id}`} className="block">
                          {/* Image hero */}
                          <div className="relative mb-3 h-44 overflow-hidden rounded-2xl border border-white/10 bg-white/5">
                            <Image
                              src={image || '/placeholder.png'}
                              alt={item.productName}
                              fill
                              className="object-cover transition group-hover:scale-[1.02]"
                              sizes="(max-width: 768px) 100vw, 600px"
                              unoptimized={image?.includes('placehold.co')}
                            />
                          </div>

                          {/* Title + badges */}
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-lg font-bold leading-tight text-white group-hover:text-emerald-300 transition">
                              {item.productName}
                            </h3>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {item.upvoteCount >= 10 && (
                                <span className="flex items-center gap-1 rounded-full bg-orange-500/15 px-2 py-0.5 text-[9px] font-bold text-orange-300">
                                  <Flame className="h-3 w-3" />
                                  Hot
                                </span>
                              )}
                              {(item.preorderCount ?? 0) > 0 && (
                                <span className="flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 text-[9px] font-bold text-violet-300">
                                  <ShoppingBag className="h-3 w-3" />
                                  {item.preorderCount}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Info tags row */}
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
                              <Sparkles className="h-3 w-3" />
                              {item.category}
                            </span>
                            {item.city && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-white/8 px-2.5 py-1 text-[10px] font-semibold text-white/50">
                                <MapPin className="h-3 w-3" />
                                {item.area ? `${item.area}, ` : ''}{item.city}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 rounded-full bg-white/6 px-2.5 py-1 text-[10px] text-white/30">
                              <Clock className="h-3 w-3" />
                              {timeAgo(item.createdAt)}
                            </span>
                            {item.status === 'open' && (
                              <span className="rounded-full bg-blue-500/12 px-2 py-0.5 text-[9px] font-bold text-blue-300">Open</span>
                            )}
                            {item.status === 'fulfilled' && (
                              <span className="rounded-full bg-green-500/12 px-2 py-0.5 text-[9px] font-bold text-green-300">Fulfilled</span>
                            )}
                          </div>

                          {/* Description */}
                          {item.description && (
                            <p className="mt-3 text-sm leading-relaxed text-white/45 line-clamp-2">
                              {item.description}
                            </p>
                          )}

                          {/* Price Range */}
                          {(item.priceRangeMin !== undefined || item.priceRangeMax !== undefined) && (
                            <p className="mt-2 text-xs font-bold text-emerald-400">
                              ₹{item.priceRangeMin ?? 0} – ₹{item.priceRangeMax ?? '∞'}
                              <span className="ml-1 text-[10px] font-normal text-white/30">expected budget</span>
                            </p>
                          )}
                        </Link>

                        {/* Action row */}
                        <div className="mt-4 flex items-center gap-4 border-t border-white/8 pt-3">
                          {/* Requester */}
                          {item.user && (
                            <div className="flex items-center gap-1.5">
                              {item.user.image ? (
                                <Image
                                  src={item.user.image}
                                  alt={item.user.name}
                                  width={20}
                                  height={20}
                                  className="rounded-full"
                                />
                              ) : (
                                <Users className="h-4 w-4 text-white/20" />
                              )}
                              <span className="text-[11px] font-semibold text-white/35">
                                {item.user.name || 'Anonymous'}
                              </span>
                            </div>
                          )}

                          <div className="flex-1" />

                          {/* Comment indicator */}
                          <Link
                            href={`/demand/${item._id}`}
                            className="flex items-center gap-1 text-[11px] text-white/30 hover:text-white/50 transition"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            {item.commentCount ?? 0}
                          </Link>

                          {/* Pre-order */}
                          <Link
                            href={`/demand/${item._id}`}
                            className="flex items-center gap-1.5 rounded-xl bg-violet-500/15 px-3 py-1.5 text-[11px] font-bold text-violet-300 transition hover:bg-violet-500/25"
                          >
                            <ShoppingBag className="h-3 w-3" />
                            Pre-order
                          </Link>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )
              })}
            </AnimatePresence>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-4">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-white/50 transition hover:bg-white/10 disabled:opacity-30"
                >
                  Previous
                </button>
                <span className="text-xs tabular-nums text-white/30">
                  {page} / {totalPages}
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-white/50 transition hover:bg-white/10 disabled:opacity-30"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        )}

        {/* PULSE DGP Leaderboard */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mt-8"
        >
          <DgpLeaderboard />
        </motion.div>
      </div>
    </div>
    </>
  )
}

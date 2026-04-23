'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import { useSession } from 'next-auth/react'
import { useRouter, useSearchParams } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpDown, ChevronDown, Clock, Search, SlidersHorizontal, Sparkles, Trash2, TrendingUp, X } from 'lucide-react'

import GroceryItemCard from '@/components/GroceryItemCard'
import { trackProductClick, trackSearch } from '@/lib/eventTracker'

interface Product {
  _id: string
  name: string
  slug?: string
  category: string
  price: string
  originalPrice?: number
  unit: string
  image: string
  brand?: string
  rating?: number
  reviewCount?: number
  discountPercent?: number
  stock?: number
}

interface SearchData {
  products: Product[]
  aiRecommendations: Product[]
  totalCount: number
  page: number
  totalPages: number
  didYouMean?: string | null
  filters: {
    categories: string[]
    brands: string[]
  }
  stores?: {
    _id: string
    storeName: string
    logoUrl?: string
    coverImageUrl?: string
    address?: { locality?: string }
    avgRating?: number
  }[]
  searchMeta?: {
    engine: 'local-index' | 'elasticsearch'
    personalized: boolean
    typoToleranceApplied: boolean
  }
}

interface InlineSuggestion {
  id: string
  name: string
  image: string
  price: string
  unit: string
  category: string
}

const RECENT_SEARCHES_KEY = 'freshiby-recent-searches'
const MAX_RECENT_SEARCHES = 8

const sortOptions = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'newest', label: 'Newest First' },
  { value: 'rating', label: 'Best Rating' },
]

export default function SearchPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { status } = useSession()

  const q = searchParams.get('q') || ''
  const currentCategory = searchParams.get('category') || ''
  const currentBrand = searchParams.get('brand') || ''
  const currentSort = searchParams.get('sort') || 'relevance'
  const currentPage = Number.parseInt(searchParams.get('page') || '1', 10)
  const currentMinPrice = searchParams.get('minPrice') || ''
  const currentMaxPrice = searchParams.get('maxPrice') || ''

  const [data, setData] = useState<SearchData | null>(null)
  const [loading, setLoading] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)
  const [lastTrackedQuery, setLastTrackedQuery] = useState('')
  const [wishlistIds, setWishlistIds] = useState<string[]>([])
  const [minPrice, setMinPrice] = useState(currentMinPrice)
  const [maxPrice, setMaxPrice] = useState(currentMaxPrice)

  // Search-page suggestions: shared across mobile and desktop.
  const [liveQuery, setLiveQuery] = useState(q)
  const [inlineSuggestions, setInlineSuggestions] = useState<InlineSuggestion[]>([])
  const [suggestionsLoading, setSuggestionsLoading] = useState(false)
  const [didYouMeanInline, setDidYouMeanInline] = useState<string | null>(null)
  const [recentSearches, setRecentSearches] = useState<string[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const suggestDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  // Load recent searches from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem(RECENT_SEARCHES_KEY)
      if (saved) setRecentSearches(JSON.parse(saved))
    } catch { /* ignore */ }
  }, [])

  // Sync liveQuery with URL query
  useEffect(() => {
    setLiveQuery(q)
    if (q) setShowSuggestions(false)
  }, [q])

  // Auto-focus search input on mount
  useEffect(() => {
    const timer = setTimeout(() => searchInputRef.current?.focus(), 100)
    return () => clearTimeout(timer)
  }, [])

  const saveRecentSearch = (term: string) => {
    const trimmed = term.trim()
    if (!trimmed) return
    const updated = [trimmed, ...recentSearches.filter(s => s.toLowerCase() !== trimmed.toLowerCase())].slice(0, MAX_RECENT_SEARCHES)
    setRecentSearches(updated)
    try { localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated)) } catch { /* ignore */ }
  }

  const removeRecentSearch = (term: string) => {
    const updated = recentSearches.filter(s => s !== term)
    setRecentSearches(updated)
    try { localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated)) } catch { /* ignore */ }
  }

  const clearAllRecentSearches = () => {
    setRecentSearches([])
    try { localStorage.removeItem(RECENT_SEARCHES_KEY) } catch { /* ignore */ }
  }

  const fetchInlineSuggestions = useCallback(async (value: string) => {
    const trimmed = value.trim()
    if (trimmed.length < 1) {
      setInlineSuggestions([])
      setDidYouMeanInline(null)
      return
    }
    setSuggestionsLoading(true)
    try {
      const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(trimmed)}`)
      if (!res.ok) throw new Error('Failed')
      const data = await res.json()
      setInlineSuggestions(data.suggestions || [])
      setDidYouMeanInline(typeof data.didYouMean === 'string' ? data.didYouMean : null)
    } catch {
      setInlineSuggestions([])
      setDidYouMeanInline(null)
    } finally {
      setSuggestionsLoading(false)
    }
  }, [])

  const handleLiveQueryChange = (value: string) => {
    setLiveQuery(value)
    setShowSuggestions(true)
    if (suggestDebounceRef.current) clearTimeout(suggestDebounceRef.current)
    if (!value.trim()) {
      setInlineSuggestions([])
      setDidYouMeanInline(null)
      return
    }
    suggestDebounceRef.current = setTimeout(() => fetchInlineSuggestions(value), 180)
  }

  const executeSearch = (term: string) => {
    const trimmed = term.trim()
    if (!trimmed) return
    saveRecentSearch(trimmed)
    setShowSuggestions(false)
    router.push(`/search?q=${encodeURIComponent(trimmed)}`)
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    executeSearch(liveQuery)
  }

  const searchData: SearchData = data ?? {
    products: [],
    aiRecommendations: [],
    totalCount: 0,
    page: 1,
    totalPages: 0,
    didYouMean: null,
    filters: {
      categories: [],
      brands: [],
    },
    searchMeta: {
      engine: 'local-index',
      personalized: false,
      typoToleranceApplied: false,
    },
  }

  const wishlistedProducts = useMemo(() => new Set(wishlistIds), [wishlistIds])

  const buildUrl = useCallback(
    (overrides: Record<string, string>) => {
      const params = new URLSearchParams()
      const merged = {
        q,
        category: currentCategory,
        brand: currentBrand,
        sort: currentSort,
        page: String(currentPage),
        minPrice: currentMinPrice,
        maxPrice: currentMaxPrice,
        ...overrides,
      }

      Object.entries(merged).forEach(([key, value]) => {
        if (value) params.set(key, value)
      })

      return `/search?${params.toString()}`
    },
    [currentBrand, currentCategory, currentMaxPrice, currentMinPrice, currentPage, currentSort, q],
  )

  useEffect(() => {
    if (!q) {
      setData(null)
      setLoading(false)
      return
    }

    const fetchResults = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams()
        if (q) params.set('q', q)
        if (currentCategory) params.set('category', currentCategory)
        if (currentBrand) params.set('brand', currentBrand)
        if (currentSort) params.set('sort', currentSort)
        if (currentMinPrice) params.set('minPrice', currentMinPrice)
        if (currentMaxPrice) params.set('maxPrice', currentMaxPrice)
        params.set('page', String(currentPage))

        const response = await fetch(`/api/search?${params.toString()}`)
        const payload = (await response.json()) as SearchData
        setData(payload)
      } catch (error) {
        console.error('Search fetch error:', error)
      } finally {
        setLoading(false)
      }
    }

    void fetchResults()
  }, [currentBrand, currentCategory, currentMaxPrice, currentMinPrice, currentPage, currentSort, q])

  useEffect(() => {
    setMinPrice(currentMinPrice)
    setMaxPrice(currentMaxPrice)
  }, [currentMaxPrice, currentMinPrice])

  useEffect(() => {
    if (status !== 'authenticated') {
      setWishlistIds([])
      return
    }

    let cancelled = false

    const fetchWishlist = async () => {
      try {
        const response = await fetch('/api/user/wishlist', { cache: 'no-store' })
        const payload = (await response.json()) as { wishlist?: string[] }
        if (!response.ok || cancelled) return
        setWishlistIds(Array.isArray(payload.wishlist) ? payload.wishlist : [])
      } catch {
        if (!cancelled) {
          setWishlistIds([])
        }
      }
    }

    void fetchWishlist()

    return () => {
      cancelled = true
    }
  }, [status])

  useEffect(() => {
    if (!q || loading || !data || lastTrackedQuery === q) return
    trackSearch(q)
    setLastTrackedQuery(q)
  }, [data, lastTrackedQuery, loading, q])

  const applyPriceFilter = () => {
    router.push(buildUrl({ minPrice, maxPrice, page: '1' }))
  }

  const handleWishlistToggle = (productId: string, wishlisted: boolean) => {
    setWishlistIds((prev) =>
      wishlisted ? Array.from(new Set([...prev, productId])) : prev.filter((id) => id !== productId),
    )
  }

  const filterPanel = (
    <div className="freshiby-luxe-panel-strong freshiby-luxe-scroll space-y-5 p-5 lg:sticky lg:top-28">
      <div>
        <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.24em] text-white/40">Category</h3>
        <div className="freshiby-luxe-scroll max-h-56 space-y-1.5 overflow-y-auto pr-1">
          <button
            onClick={() => router.push(buildUrl({ category: '', page: '1' }))}
            className={`w-full rounded-[18px] px-3 py-3 text-left text-sm transition ${
              !currentCategory
                ? 'bg-[#F5720A]/16 font-semibold text-[#FBBF24]'
                : 'text-white/65 hover:bg-white/[0.05] hover:text-white'
            }`}
          >
            All Categories
          </button>
          {data?.filters.categories.map((categoryOption) => (
            <button
              key={categoryOption}
              onClick={() => router.push(buildUrl({ category: categoryOption, page: '1' }))}
              className={`w-full rounded-[18px] px-3 py-3 text-left text-sm transition ${
                currentCategory === categoryOption
                  ? 'bg-[#F5720A]/16 font-semibold text-[#FBBF24]'
                  : 'text-white/65 hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              {categoryOption}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.24em] text-white/40">Price Range</h3>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <input
            type="number"
            placeholder="Min"
            value={minPrice}
            onChange={(event) => setMinPrice(event.target.value)}
            className="freshiby-luxe-input py-3 text-sm"
          />
          <span className="text-sm text-white/24">-</span>
          <input
            type="number"
            placeholder="Max"
            value={maxPrice}
            onChange={(event) => setMaxPrice(event.target.value)}
            className="freshiby-luxe-input py-3 text-sm"
          />
        </div>
        <button
          onClick={applyPriceFilter}
          className="mt-3 w-full rounded-[18px] bg-gradient-to-r from-[#22C55E] to-[#16A34A] py-3 text-sm font-semibold text-white shadow-[0_18px_40px_-24px_rgba(34,197,94,0.42)] transition hover:-translate-y-0.5 hover:shadow-[0_28px_54px_-28px_rgba(34,197,94,0.52)]"
        >
          Apply range
        </button>
      </div>

      {data?.filters.brands && data.filters.brands.length > 0 ? (
        <div>
          <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.24em] text-white/40">Brand</h3>
          <div className="freshiby-luxe-scroll max-h-56 space-y-1.5 overflow-y-auto pr-1">
            <button
              onClick={() => router.push(buildUrl({ brand: '', page: '1' }))}
              className={`w-full rounded-[18px] px-3 py-3 text-left text-sm transition ${
                !currentBrand
                  ? 'bg-[#F5720A]/16 font-semibold text-[#FBBF24]'
                  : 'text-white/65 hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              All Brands
            </button>
            {data.filters.brands.map((brandOption) => (
              <button
                key={brandOption}
                onClick={() => router.push(buildUrl({ brand: brandOption, page: '1' }))}
                className={`w-full rounded-[18px] px-3 py-3 text-left text-sm transition ${
                  currentBrand === brandOption
                    ? 'bg-[#F5720A]/16 font-semibold text-[#FBBF24]'
                    : 'text-white/65 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                {brandOption}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {currentCategory || currentBrand || currentMinPrice || currentMaxPrice ? (
        <button
          onClick={() => {
            setMinPrice('')
            setMaxPrice('')
            router.push(buildUrl({ category: '', brand: '', minPrice: '', maxPrice: '', page: '1' }))
          }}
          className="w-full rounded-[18px] border border-[#F43F5E]/20 bg-[#F43F5E]/10 py-3 text-sm font-semibold text-[#FFD4DD] transition hover:bg-[#F43F5E]/14"
        >
          Clear all filters
        </button>
      ) : null}
    </div>
  )

  return (
    <div className="freshiby-luxe-page pb-16 pt-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <section className="freshiby-luxe-panel px-6 py-8 sm:px-8">
          <div className="max-w-2xl mb-6">
            <p className="text-[0.78rem] font-semibold uppercase tracking-[0.3em] text-[#FBBF24]">Search the market</p>
            <h1 className="mt-3 text-3xl font-bold tracking-[-0.05em] text-white sm:text-[2.5rem]">
              {q ? <>Results for &ldquo;{q}&rdquo;</> : 'What are you looking for?'}
            </h1>
          </div>

          <form onSubmit={handleSearchSubmit} className="relative max-w-3xl lg:hidden">
            <div className="group flex h-14 items-center rounded-[30px] border border-white/10 bg-[var(--color-bg-input)]/94 px-5 shadow-[0_26px_60px_-34px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-2xl transition-all duration-300 focus-within:-translate-y-0.5 focus-within:border-[#22C55E]/50 focus-within:shadow-[0_30px_70px_-34px_rgba(34,197,94,0.24),0_18px_48px_-34px_rgba(0,0,0,0.85)]">
              <Search className="mr-3 h-6 w-6 shrink-0 text-white/42 transition-colors group-focus-within:text-[#4ADE80]" />
              <input
                ref={searchInputRef}
                type="text"
                value={liveQuery}
                onChange={(e) => handleLiveQueryChange(e.target.value)}
                onFocus={() => { if (!q || liveQuery !== q) setShowSuggestions(true) }}
                placeholder="Search for groceries, brands, categories..."
                className="w-full bg-transparent text-[0.98rem] font-medium text-white/92 outline-none placeholder:text-white/35"
                autoComplete="off"
              />
              {liveQuery && (
                <button type="button" onClick={() => { setLiveQuery(''); setInlineSuggestions([]); setShowSuggestions(true); searchInputRef.current?.focus() }} className="mr-2 rounded-full p-1.5 text-white/40 transition hover:bg-white/10 hover:text-white/70">
                  <X className="h-4 w-4" />
                </button>
              )}
              <button type="submit" className="shrink-0 rounded-[20px] bg-gradient-to-r from-[#22C55E] to-[#16A34A] px-5 py-2 text-sm font-semibold text-white shadow-[0_18px_36px_-22px_rgba(34,197,94,0.42)] transition hover:opacity-95">Search</button>
            </div>
          </form>

          {/* Live inline suggestions */}
          <AnimatePresence>
            {showSuggestions && (liveQuery.trim().length > 0 || recentSearches.length > 0) && (inlineSuggestions.length > 0 || suggestionsLoading || didYouMeanInline || liveQuery.trim().length === 0) && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="mt-3 max-w-3xl lg:hidden rounded-[24px] border border-white/10 bg-[rgba(15,26,15,0.96)] p-3 shadow-[0_32px_80px_-40px_rgba(0,0,0,0.9)] backdrop-blur-2xl"
              >
                {liveQuery.trim().length === 0 ? (
                  <>
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-white/45">
                        <Clock className="h-3.5 w-3.5" />
                        Recent searches
                      </div>
                      <button
                        type="button"
                        onClick={clearAllRecentSearches}
                        className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-white/40 transition hover:bg-white/5 hover:text-white/60"
                      >
                        <Trash2 className="h-3 w-3" />
                        Clear all
                      </button>
                    </div>
                    <div className="space-y-2">
                      {recentSearches.map((term) => (
                        <div
                          key={`focused-recent-${term}`}
                          className="group flex items-center gap-2 rounded-[18px] border border-white/8 bg-white/[0.04] px-3 py-2.5 transition hover:border-[#22C55E]/20 hover:bg-[#22C55E]/[0.06]"
                        >
                          <button
                            type="button"
                            onClick={() => executeSearch(term)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          >
                            <Clock className="h-4 w-4 shrink-0 text-white/35" />
                            <span className="truncate text-sm font-medium text-white/80 transition group-hover:text-[#4ADE80]">
                              {term}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeRecentSearch(term)}
                            className="rounded-full p-1 text-white/25 transition hover:bg-white/10 hover:text-white/60"
                            aria-label={`Remove ${term} from recent searches`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    {didYouMeanInline && didYouMeanInline.toLowerCase() !== liveQuery.trim().toLowerCase() && (
                      <button
                        onClick={() => executeSearch(didYouMeanInline)}
                        className="mb-2 flex w-full items-center gap-2 rounded-[18px] px-4 py-3 text-left text-sm font-semibold text-[#FBBF24] transition hover:bg-[#F5720A]/10"
                      >
                        <Sparkles className="h-4 w-4 text-[#FBBF24]" />
                        Did you mean &ldquo;{didYouMeanInline}&rdquo;?
                      </button>
                    )}
                    {suggestionsLoading && inlineSuggestions.length === 0 ? (
                      <div className="flex items-center gap-3 px-4 py-4">
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-[#22C55E]" />
                        <span className="text-sm text-white/50">Finding matches...</span>
                      </div>
                    ) : (
                      <div className="space-y-0.5">
                        {inlineSuggestions.map((s) => {
                          const lowerQuery = liveQuery.trim().toLowerCase()
                          const matchIndex = s.name.toLowerCase().indexOf(lowerQuery)
                          return (
                            <button
                              key={s.id}
                              onClick={() => executeSearch(s.name)}
                              className="flex w-full items-center gap-3 rounded-[18px] px-3 py-2.5 text-left transition hover:bg-white/[0.06]"
                            >
                              <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-[14px] border border-white/10 bg-white/5">
                                {s.image ? (
                                  <Image src={s.image} alt={s.name} fill sizes="40px" className="object-contain p-1" />
                                ) : (
                                  <div className="h-full w-full bg-gradient-to-br from-[#22C55E]/18 to-[#1E3A2A]" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-white/90">
                                  {matchIndex >= 0 ? (
                                    <>
                                      {s.name.slice(0, matchIndex)}
                                      <span className="font-bold text-[#FBBF24]">{s.name.slice(matchIndex, matchIndex + lowerQuery.length)}</span>
                                      {s.name.slice(matchIndex + lowerQuery.length)}
                                    </>
                                  ) : s.name}
                                </p>
                                <p className="mt-0.5 truncate text-xs text-white/40">{s.category} - {s.price}/{s.unit}</p>
                              </div>
                              <TrendingUp className="h-3.5 w-3.5 shrink-0 text-white/20" />
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Recent searches when the search box is idle */}
          {!q && !showSuggestions && recentSearches.length > 0 && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-white/45">
                  <Clock className="h-3.5 w-3.5" />
                  Recent searches
                </div>
                <button onClick={clearAllRecentSearches} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-white/40 transition hover:bg-white/5 hover:text-white/60">
                  <Trash2 className="h-3 w-3" />
                  Clear all
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((term) => (
                  <div key={term} className="group flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] pl-4 pr-2 py-2 transition hover:border-[#22C55E]/20 hover:bg-[#22C55E]/[0.06]">
                    <button onClick={() => executeSearch(term)} className="text-sm font-medium text-white/70 transition group-hover:text-[#4ADE80]">
                      {term}
                    </button>
                    <button onClick={() => removeRecentSearch(term)} className="rounded-full p-1 text-white/25 transition hover:bg-white/10 hover:text-white/60">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Empty state when no query */}
          {!q && (
            <div className="mt-8 flex flex-col items-center text-center">
              <div className="freshiby-empty-illustration mb-5">
                <Search className="h-12 w-12 text-[#FBBF24]" />
              </div>
              <h2 className="text-2xl font-semibold text-white">Find tonight&apos;s essentials faster</h2>
              <p className="mt-3 max-w-xl text-sm leading-8 text-white/45">
                Start typing to see live suggestions, or browse your recent searches above.
              </p>
            </div>
          )}
        </section>

        {q && (<>
        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="freshiby-luxe-chip text-sm font-semibold text-white/78">
            <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E] shadow-[0_0_16px_rgba(34,197,94,0.52)]" />
            {(data?.totalCount ?? 0).toLocaleString('en-IN')} products found
          </div>

          <div className="flex items-center gap-3">
            <div className="relative z-20">
              <button
                onClick={() => setSortOpen((prev) => !prev)}
                className="freshiby-luxe-chip min-w-[188px] justify-between text-sm font-semibold text-white/82"
              >
                <span className="inline-flex items-center gap-2">
                  <ArrowUpDown className="h-4 w-4 text-[#FBBF24]/80" />
                  {sortOptions.find((option) => option.value === currentSort)?.label || 'Sort'}
                </span>
                <ChevronDown className="h-4 w-4 text-white/40" />
              </button>

              <AnimatePresence>
                {sortOpen ? (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="freshiby-luxe-panel-strong absolute right-0 top-full z-50 mt-3 min-w-[220px] p-2"
                  >
                    {sortOptions.map((option) => (
                      <button
                        key={option.value}
                        onClick={() => {
                          setSortOpen(false)
                          router.push(buildUrl({ sort: option.value, page: '1' }))
                        }}
                        className={`w-full rounded-[18px] px-4 py-3 text-left text-sm transition ${
                          currentSort === option.value
                            ? 'bg-[#F5720A]/16 font-semibold text-[#FBBF24]'
                            : 'text-white/68 hover:bg-white/[0.05] hover:text-white'
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            <button
              onClick={() => setFiltersOpen((prev) => !prev)}
              className="freshiby-luxe-chip text-sm font-semibold text-white/82 lg:hidden"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#FBBF24]/80" />
              Filters
            </button>
          </div>
        </div>

        {data?.didYouMean && data.didYouMean.toLowerCase() !== q.toLowerCase() ? (
          <button
            onClick={() => router.push(buildUrl({ q: data.didYouMean || '', page: '1' }))}
            className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#F5720A]/16 bg-[#F5720A]/10 px-4 py-3 text-sm font-semibold text-[#FBBF24] transition hover:bg-[#F5720A]/14"
          >
            <Sparkles className="h-4 w-4" />
            Did you mean &ldquo;{data.didYouMean}&rdquo;?
          </button>
        ) : null}

        <div className="mt-6 flex gap-6">
          <aside className={`${filtersOpen ? 'fixed inset-0 z-50 bg-black/60 backdrop-blur-sm lg:static lg:bg-transparent' : 'hidden lg:block'} lg:w-72 shrink-0`}>
            <div className={`${filtersOpen ? 'absolute right-0 top-0 h-full w-[min(88vw,360px)] p-4' : 'lg:block'}`}>
              {filtersOpen ? (
                <div className="mb-4 flex items-center justify-between px-1 lg:hidden">
                  <h2 className="text-base font-semibold text-white">Filters</h2>
                  <button onClick={() => setFiltersOpen(false)} className="freshiby-luxe-chip !p-2 text-white/70">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : null}
              {filterPanel}
            </div>
          </aside>

          <main className="min-w-0 flex-1">
            {!loading && data?.aiRecommendations && data.aiRecommendations.length > 0 ? (
              <section className="freshiby-luxe-panel mb-6 p-5">
                <div className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.24em] text-[#FBBF24]">
                  <Sparkles className="h-4 w-4 text-[#FBBF24]" />
                  AI picks for this search
                </div>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                  {data.aiRecommendations.map((product, index) => (
                    <GroceryItemCard
                      key={`ai-pick-${product._id}`}
                      item={product}
                      initialWishlisted={wishlistedProducts.has(product._id)}
                      onWishlistToggle={handleWishlistToggle}
                      onProductClick={() => trackProductClick(product._id, product.category, 'search-ai-picks', index)}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            {data?.stores && data.stores.length > 0 && (
              <section className="mb-10">
                <h3 className="mb-4 text-xs font-bold uppercase tracking-[0.24em] text-white/40">Stores Matching &ldquo;{q}&rdquo;</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {data.stores.map((store) => (
                    <div
                      key={`store-${store._id}`}
                      onClick={() => router.push(`/store/${store._id}`)}
                      className="group cursor-pointer flex items-center justify-between rounded-[22px] border border-white/10 p-4 transition hover:bg-white/[0.04]"
                    >
                      <div className="flex items-center gap-4">
                        <div className="relative h-14 w-14 overflow-hidden rounded-[14px] bg-white/5 border border-white/10">
                          {store.logoUrl ? (
                            <Image src={store.logoUrl} alt={store.storeName} fill className="object-cover" sizes="56px" />
                          ) : (
                            <div className="h-full w-full bg-gradient-to-br from-[#22C55E]/18 to-[#1E3A2A]" />
                          )}
                        </div>
                        <div>
                          <div className="text-base font-semibold text-white group-hover:text-[#4ADE80] transition">
                            {store.storeName}
                          </div>
                          <div className="mt-1 text-xs text-white/40">
                            {store.address?.locality || 'Local Store'}
                          </div>
                        </div>
                      </div>
                      <ChevronDown className="h-5 w-5 -rotate-90 text-white/20 transition group-hover:text-white/40" />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {loading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 12 }).map((_, index) => (
                  <div key={index} className="freshiby-luxe-panel-strong animate-pulse p-3">
                    <div className="mb-3 aspect-square rounded-[22px] bg-white/[0.05]" />
                    <div className="mb-2 h-3 w-3/4 rounded-full bg-white/[0.05]" />
                    <div className="h-3 w-1/2 rounded-full bg-white/[0.05]" />
                  </div>
                ))}
              </div>
            ) : data?.products.length === 0 ? (
              <div className="freshiby-luxe-panel-strong flex flex-col items-center justify-center px-6 py-24 text-center">
                <div className="freshiby-empty-illustration mb-5">
                  <Search className="h-14 w-14 text-[#FBBF24]" />
                </div>
                <h2 className="text-2xl font-semibold text-white">No products found</h2>
                <p className="mt-3 max-w-md text-sm leading-7 text-white/54">
                  Try a broader search or clear a filter to reopen the catalog.
                </p>
                {currentCategory || currentBrand || currentMinPrice || currentMaxPrice ? (
                  <button
                    onClick={() => {
                      setMinPrice('')
                      setMaxPrice('')
                      router.push(buildUrl({ category: '', brand: '', minPrice: '', maxPrice: '', page: '1' }))
                    }}
                    className="mt-6 inline-flex h-11 items-center justify-center rounded-full border border-[var(--freshiby-border)] bg-[rgba(36,51,36,0.9)] px-5 text-sm font-medium text-white transition hover:border-[var(--freshiby-border-strong)] hover:bg-[rgba(42,61,42,0.96)]"
                  >
                    Clear filters
                  </button>
                ) : null}
              </div>
            ) : (
              <>
                {searchData.stores && searchData.stores.length > 0 ? (
                  <section className="freshiby-luxe-panel mb-6 p-5">
                    <div className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.24em] text-[#22C55E]">
                      <Sparkles className="h-4 w-4 text-[#22C55E]" />
                      Matching Stores
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {searchData.stores.map((store) => (
                        <div key={`store-${store._id}`} onClick={() => router.push(`/store/${store._id}`)} className="cursor-pointer group flex items-center gap-4 rounded-[22px] border border-white/10 bg-white/5 p-4 transition-all hover:bg-white/10">
                          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border border-white/20">
                            {store.logoUrl ? (
                              <Image src={store.logoUrl} alt={store.storeName} fill className="object-cover" />
                            ) : (
                              <div className="h-full w-full bg-gradient-to-br from-[#22C55E]/18 to-[#1E3A2A]" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className="truncate text-base font-semibold text-white">{store.storeName}</h3>
                            <p className="truncate text-xs text-white/50">{store.address?.locality || 'Local Store'}</p>
                            {store.avgRating && <p className="text-xs text-[#FBBF24] mt-1">★ {Number(store.avgRating).toFixed(1)}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ) : null}

                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                  {searchData.products.map((product, index) => (
                    <motion.div
                      key={product._id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.03 }}
                    >
                      <GroceryItemCard
                        item={product}
                        initialWishlisted={wishlistedProducts.has(product._id)}
                        onWishlistToggle={handleWishlistToggle}
                        onProductClick={() => trackProductClick(product._id, product.category, 'search-results', index)}
                      />
                    </motion.div>
                  ))}
                </div>

                {searchData.totalPages > 1 ? (
                  <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                    {currentPage > 1 ? (
                      <button
                        onClick={() => router.push(buildUrl({ page: String(currentPage - 1) }))}
                        className="freshiby-luxe-chip text-sm font-semibold text-white/78"
                      >
                        Previous
                      </button>
                    ) : null}
                    <span className="freshiby-luxe-chip text-sm text-white/58">
                      Page {currentPage} of {searchData.totalPages}
                    </span>
                    {currentPage < searchData.totalPages ? (
                      <button
                        onClick={() => router.push(buildUrl({ page: String(currentPage + 1) }))}
                        className="freshiby-luxe-chip text-sm font-semibold text-white/78"
                      >
                        Next
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </main>
        </div>
        </>)}
      </div>
    </div>
  )
}

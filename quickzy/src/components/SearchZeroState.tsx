'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { motion } from 'framer-motion'
import { Clock, Flame, Search, Sparkles, TrendingUp } from 'lucide-react'

type SearchSuggestion = {
  _id?: string
  name: string
  image?: string
  category?: string
}

type Props = {
  onSelect: (query: string) => void
}

export default function SearchZeroState({ onSelect }: Props) {
  const [recentSearches, setRecentSearches] = useState<string[]>([])
  const [trending, setTrending] = useState<string[]>([])
  const [aiSuggestions, setAiSuggestions] = useState<SearchSuggestion[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Load recent searches from localStorage
    try {
      const saved = localStorage.getItem('freshiby_recent_searches')
      if (saved) setRecentSearches(JSON.parse(saved).slice(0, 6))
    } catch {
      /* ignore */
    }

    // Fetch trending + AI suggestions
    const fetchData = async () => {
      try {
        const res = await fetch('/api/recommendations?context=search-zero&limit=8', {
          credentials: 'include',
        })
        const data = await res.json()
        if (res.ok) {
          if (Array.isArray(data.trending)) {
            setTrending(data.trending.slice(0, 8))
          } else {
            // Fallback trending terms
            setTrending([
              'Organic Milk',
              'Brown Rice',
              'Fresh Paneer',
              'Atta 5kg',
              'Green Tea',
              'Oats',
              'Fruits Combo',
              'Eggs 12pc',
            ])
          }
          if (Array.isArray(data.items)) {
            setAiSuggestions(data.items.slice(0, 6))
          }
        }
      } catch {
        setTrending([
          'Organic Milk',
          'Brown Rice',
          'Fresh Paneer',
          'Atta 5kg',
          'Green Tea',
          'Oats',
        ])
      } finally {
        setLoading(false)
      }
    }
    void fetchData()
  }, [])

  const popularCategories = [
    { label: 'Fruits & Vegetables', emoji: '🥬' },
    { label: 'Dairy & Eggs', emoji: '🥛' },
    { label: 'Snacks', emoji: '🍿' },
    { label: 'Beverages', emoji: '🧃' },
    { label: 'Rice & Dal', emoji: '🍚' },
    { label: 'Bakery', emoji: '🍞' },
  ]

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.2 }}
      className="max-h-[70vh] space-y-5 overflow-y-auto p-4"
    >
      {/* Recent Searches */}
      {recentSearches.length > 0 && (
        <section>
          <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-white/30">
            <Clock className="h-3 w-3" />
            Recent Searches
          </div>
          <div className="flex flex-wrap gap-2">
            {recentSearches.map((term) => (
              <button
                key={term}
                onClick={() => onSelect(term)}
                className="flex items-center gap-1.5 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-1.5 text-xs font-semibold text-white/50 transition hover:bg-white/[0.06] hover:text-white/70"
              >
                <Clock className="h-3 w-3 text-white/20" />
                {term}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Trending Searches */}
      <section>
        <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-white/30">
          <Flame className="h-3 w-3 text-orange-400/60" />
          Trending Now
        </div>
        <div className="flex flex-wrap gap-2">
          {trending.map((term, idx) => (
            <motion.button
              key={term}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: idx * 0.03 }}
              onClick={() => onSelect(term)}
              className="flex items-center gap-1.5 rounded-xl border border-orange-500/15 bg-orange-500/5 px-3 py-1.5 text-xs font-semibold text-orange-200/70 transition hover:bg-orange-500/10 hover:text-orange-200"
            >
              <TrendingUp className="h-3 w-3" />
              {term}
            </motion.button>
          ))}
        </div>
      </section>

      {/* AI Suggestions */}
      {aiSuggestions.length > 0 && (
        <section>
          <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-white/30">
            <Sparkles className="h-3 w-3 text-violet-400/60" />
            Suggested For You
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {aiSuggestions.map((item, idx) => (
              <motion.button
                key={item._id ?? `sug-${idx}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 + idx * 0.04 }}
                onClick={() => onSelect(item.name)}
                className="flex items-center gap-2.5 rounded-xl border border-white/8 bg-white/[0.03] p-2.5 text-left transition hover:bg-white/[0.06]"
              >
                {item.image ? (
                  <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-white/8 bg-white/5">
                    <Image
                      src={item.image}
                      alt={item.name}
                      fill
                      sizes="36px"
                      className="object-contain p-1"
                    />
                  </div>
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/10">
                    <Search className="h-4 w-4 text-violet-400/50" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white/70">{item.name}</p>
                  {item.category && (
                    <p className="text-[10px] text-white/25">{item.category}</p>
                  )}
                </div>
              </motion.button>
            ))}
          </div>
        </section>
      )}

      {/* Popular Categories */}
      <section>
        <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-white/30">
          <Search className="h-3 w-3" />
          Popular Categories
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {popularCategories.map((cat) => (
            <button
              key={cat.label}
              onClick={() => onSelect(cat.label)}
              className="flex flex-col items-center gap-1.5 rounded-xl border border-white/8 bg-white/[0.03] py-3 transition hover:bg-white/[0.06]"
            >
              <span className="text-lg">{cat.emoji}</span>
              <span className="text-[10px] font-semibold text-white/40">{cat.label}</span>
            </button>
          ))}
        </div>
      </section>
    </motion.div>
  )
}

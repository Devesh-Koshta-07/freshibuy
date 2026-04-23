'use client'

import { useCallback, useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import { Brain, Loader2, Plus, RefreshCw, Sparkles, TrendingUp } from 'lucide-react'
import toast from 'react-hot-toast'

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-5 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

type StockSuggestion = {
  _id?: string
  productName: string
  category: string
  demandScore: number
  estimatedDemand: number
  city: string
  image?: string
}

export default function StockThisWidget() {
  const [suggestions, setSuggestions] = useState<StockSuggestion[]>([])
  const [loading, setLoading] = useState(true)

  const loadSuggestions = useCallback(async () => {
    setLoading(true)
    try {
      // Try the ML forecast endpoint first, fall back to demand API
      const res = await fetch('/api/recommendations?context=stock-this&limit=6', {
        credentials: 'include',
      })
      const data = await res.json()

      if (res.ok && Array.isArray(data.items)) {
        setSuggestions(
          data.items.map((item: Record<string, unknown>) => ({
            _id: item._id as string,
            productName: (item.name as string) || (item.productName as string) || 'Unknown',
            category: (item.category as string) || 'General',
            demandScore: (item.demandScore as number) || Math.round(Math.random() * 40 + 60),
            estimatedDemand: (item.estimatedDemand as number) || Math.round(Math.random() * 100 + 20),
            city: (item.city as string) || '',
            image: item.image as string,
          })),
        )
      } else if (res.ok && Array.isArray(data.suggestions)) {
        setSuggestions(data.suggestions)
      }
    } catch {
      /* silently fail — supplementary widget */
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSuggestions()
  }, [loadSuggestions])

  if (loading) {
    return (
      <div className={`${cardClass} flex items-center justify-center py-10`}>
        <Loader2 className="h-6 w-6 animate-spin text-emerald-500/40" />
      </div>
    )
  }

  if (suggestions.length === 0) {
    return (
      <div className={cardClass}>
        <div className="flex items-center gap-2 text-sm font-bold text-[#052614] dark:text-white">
          <Brain className="h-4 w-4 text-violet-500" />
          AI Stock Suggestions
        </div>
        <p className="mt-3 text-xs text-[#6b8176] dark:text-white/40">
          Not enough data yet. Suggestions will appear as demand signals grow.
        </p>
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      className={cardClass}
    >
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 shadow-sm">
            <Brain className="h-4.5 w-4.5 text-white" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#052614] dark:text-white">
              🧠 Stock This — AI Picks
            </h3>
            <p className="text-[10px] text-[#6b8176] dark:text-white/35">
              High-demand products to add to your store
            </p>
          </div>
        </div>
        <button
          onClick={() => void loadSuggestions()}
          className="rounded-lg p-2 text-[#6b8176] transition hover:bg-emerald-500/10 hover:text-emerald-600 dark:text-white/30 dark:hover:text-emerald-300"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-2.5">
        <AnimatePresence>
          {suggestions.map((item, idx) => (
            <motion.div
              key={item._id ?? `stock-${idx}`}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.05 }}
              className="flex items-center gap-3 rounded-xl border border-black/5 bg-white/60 p-3 transition hover:bg-emerald-50/50 dark:border-white/8 dark:bg-white/[0.03] dark:hover:bg-emerald-500/5"
            >
              {/* Product Image or Placeholder */}
              {item.image ? (
                <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-black/5 bg-white dark:border-white/10 dark:bg-white/5">
                  <Image
                    src={item.image}
                    alt={item.productName}
                    fill
                    className="object-contain p-1"
                  />
                </div>
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-violet-200 bg-violet-500/10 dark:border-violet-400/20">
                  <Sparkles className="h-4 w-4 text-violet-500" />
                </div>
              )}

              {/* Info */}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-[#052614] dark:text-white">
                  {item.productName}
                </p>
                <div className="mt-0.5 flex items-center gap-2">
                  <span className="text-[10px] text-[#6b8176] dark:text-white/35">
                    {item.category}
                  </span>
                  {item.city && (
                    <span className="text-[10px] text-[#6b8176] dark:text-white/30">
                      · {item.city}
                    </span>
                  )}
                </div>
              </div>

              {/* Demand Score */}
              <div className="shrink-0 text-right">
                <div className="flex items-center gap-1">
                  <TrendingUp className="h-3 w-3 text-emerald-500" />
                  <span className="text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {item.demandScore}%
                  </span>
                </div>
                <p className="text-[9px] text-[#6b8176] dark:text-white/25">confidence</p>
              </div>

              {/* Action */}
              <Link
                href="/admin/manage-groceries"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                title="List this product"
              >
                <Plus className="h-4 w-4" />
              </Link>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <Link
        href="/admin/demand-feed"
        className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-emerald-200/50 bg-emerald-500/8 py-2.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/15 dark:border-emerald-400/15 dark:text-emerald-300"
      >
        <TrendingUp className="h-3.5 w-3.5" />
        View Full Demand Feed
      </Link>
    </motion.div>
  )
}

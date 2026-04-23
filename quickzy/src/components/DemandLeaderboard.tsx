'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Trophy, TrendingUp, Crown, Flame, Users } from 'lucide-react'

type LeaderboardItem = {
  _id: string
  productName: string
  category: string
  city: string
  upvoteCount: number
  status: string
}

const medals = ['🥇', '🥈', '🥉']

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

export default function DemandLeaderboard() {
  const [items, setItems] = useState<LeaderboardItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/demand/trending', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => setItems(data.items || []))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className={`${cardClass} animate-pulse`}>
        <div className="h-6 w-48 rounded bg-emerald-200/30 dark:bg-white/10" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-12 rounded-2xl bg-emerald-100/30 dark:bg-white/5" />
          ))}
        </div>
      </div>
    )
  }

  if (items.length === 0) return null

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.15 }}
      className={cardClass}
    >
      {/* Header */}
      <div className="mb-5 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 shadow-[0_8px_24px_-8px_rgba(245,158,11,0.5)]">
          <Trophy className="h-5 w-5 text-white" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
            Most Wanted This Week
          </h2>
          <p className="text-xs text-[#6b8176] dark:text-white/40">Top 10 community demands</p>
        </div>
      </div>

      {/* List */}
      <div className="space-y-2.5">
        {items.slice(0, 10).map((item, index) => (
          <motion.div
            key={item._id}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25, delay: index * 0.05 }}
            className={`group flex items-center gap-3 rounded-2xl border px-4 py-3 transition-all duration-200 hover:-translate-y-0.5 ${
              index < 3
                ? 'border-amber-200/40 bg-gradient-to-r from-amber-50/60 to-orange-50/40 dark:border-amber-400/15 dark:from-amber-500/10 dark:to-orange-500/5'
                : 'border-white/30 bg-white/40 dark:border-white/5 dark:bg-white/[0.03]'
            }`}
          >
            {/* Rank */}
            <span className="flex h-8 w-8 shrink-0 items-center justify-center text-lg font-extrabold">
              {index < 3 ? medals[index] : (
                <span className="text-sm text-[#6b8176] dark:text-white/40">
                  {index + 1}
                </span>
              )}
            </span>

            {/* Product info */}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#052614] dark:text-white">
                {item.productName}
              </p>
              <div className="flex items-center gap-2 text-[11px] text-[#6b8176] dark:text-white/40">
                <span>{item.category}</span>
                <span>·</span>
                <span>{item.city}</span>
              </div>
            </div>

            {/* Upvote count */}
            <div className="flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              {index === 0 ? (
                <Crown className="h-3.5 w-3.5 text-amber-500" />
              ) : index < 3 ? (
                <Flame className="h-3.5 w-3.5 text-orange-400" />
              ) : (
                <Users className="h-3.5 w-3.5" />
              )}
              {item.upvoteCount.toLocaleString('en-IN')}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Share CTA */}
      <div className="mt-5 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/35">
          Help decide what stores stock next →{' '}
          <a
            href="/demand"
            className="text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300"
          >
            Vote now
          </a>
        </p>
      </div>
    </motion.div>
  )
}

'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Bell, Flame, Loader2, MapPin, Sparkles, TrendingUp } from 'lucide-react'

import AdminNotifications from '@/components/admin/AdminNotifications'

type DemandSignal = {
  _id: string
  productName: string
  category: string
  city: string
  description?: string
  status: 'open' | 'trending' | 'high_demand' | 'fulfilled'
  upvoteCount: number
  downvoteCount?: number
  preorderCount?: number
}

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

const buildListingHref = (item: DemandSignal) => {
  const params = new URLSearchParams({
    demandRequestId: item._id,
    productName: item.productName,
    category: item.category,
  })

  if (item.description) {
    params.set('description', item.description)
  }

  return `/admin/listings?${params.toString()}`
}

export default function AdminDemandFeedPage() {
  const [items, setItems] = useState<DemandSignal[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/demand/feed?sort=most_wanted&limit=12', { credentials: 'include', cache: 'no-store' })
      .then((response) => response.json())
      .then((data) => setItems(data.items || []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-8">
      <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
          DEMAND SIGNALS
        </p>
        <h1 className="mt-2 text-4xl font-extrabold tracking-[-0.045em] text-[#052614] dark:text-white">
          Stock what people already want.
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#335044] dark:text-white/60">
          This board replaces the old seller-request flow. Use it to spot high-intent demand, open the demand-linked
          listing form, and submit products for moderator or super admin approval.
        </p>
      </motion.header>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <section className={`${cardClass} space-y-5`}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-orange-200/50 bg-orange-50/60 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-orange-700 dark:border-orange-400/20 dark:bg-orange-500/10 dark:text-orange-200">
                <Sparkles className="h-3.5 w-3.5" />
                Trending Requests
              </div>
              <p className="mt-3 text-sm text-[#335044] dark:text-white/55">
                Users are requesting, voting, and pre-ordering these products right now.
              </p>
            </div>
            <Link
              href="/admin/listings"
              className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-500/15 dark:border-emerald-400/20 dark:text-emerald-200"
            >
              Submit listing
            </Link>
          </div>

          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-[1.5rem] border border-dashed border-white/30 bg-white/30 p-8 text-center text-sm text-[#335044] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/45">
              No active demand signals yet.
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={item._id}
                  className="rounded-[1.5rem] border border-white/30 bg-white/45 p-4 transition hover:-translate-y-0.5 hover:bg-white/60 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.05]"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-200">
                          {item.status.replace('_', ' ')}
                        </span>
                        <span className="text-xs text-[#6b8176] dark:text-white/40">{item.category}</span>
                        <span className="text-xs text-[#6b8176] dark:text-white/40">•</span>
                        <span className="inline-flex items-center gap-1 text-xs text-[#6b8176] dark:text-white/40">
                          <MapPin className="h-3.5 w-3.5" />
                          {item.city}
                        </span>
                      </div>
                      <h2 className="mt-3 text-lg font-bold tracking-[-0.03em] text-[#052614] dark:text-white">
                        {item.productName}
                      </h2>
                      {item.description ? (
                        <p className="mt-2 line-clamp-2 text-sm leading-6 text-[#335044] dark:text-white/55">
                          {item.description}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                      <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/10 px-3 py-1.5 text-xs font-semibold text-orange-700 dark:text-orange-200">
                        <TrendingUp className="h-3.5 w-3.5" />
                        {item.upvoteCount} upvotes
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-200">
                        <Flame className="h-3.5 w-3.5" />
                        {item.preorderCount ?? 0} pre-orders
                      </span>
                      <Link
                        href={buildListingHref(item)}
                        className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-green-500 px-4 py-2 text-xs font-semibold text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] transition hover:-translate-y-0.5"
                      >
                        List this product
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={`${cardClass} space-y-4`}>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 shadow-[0_8px_24px_-8px_rgba(245,158,11,0.45)]">
              <Bell className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-[-0.03em] text-[#052614] dark:text-white">
                Store Notifications
              </h2>
              <p className="text-xs text-[#6b8176] dark:text-white/40">
                Demand alerts, listing decisions, and order updates.
              </p>
            </div>
          </div>
          <AdminNotifications />
        </section>
      </div>
    </div>
  )
}

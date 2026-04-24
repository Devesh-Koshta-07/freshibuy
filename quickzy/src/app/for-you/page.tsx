'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  Clock,
  Flame,
  Loader2,
  MapPin,
  RefreshCw,
  Sparkles,
  Star,
  TrendingUp,
  Zap,
} from 'lucide-react'
import RecommendationCarousel from '@/components/RecommendationCarousel'
import { useSession } from 'next-auth/react'
import Nav from '@/components/Nav'

const cardClass =
  'relative overflow-hidden rounded-[1.75rem] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(28,43,28,0.96)_0%,rgba(15,26,15,0.98)_100%)] p-6 shadow-[0_24px_70px_-56px_rgba(0,0,0,0.45)] backdrop-blur-2xl'

const aisles = [
  {
    key: 'reorder',
    title: 'Reorder Soon',
    icon: Clock,
    emoji: '🔄',
    desc: 'Based on your purchase cadence',
    context: 'reorder',
    accent: 'from-blue-500 to-cyan-500',
  },
  {
    key: 'for-you',
    title: 'Picked For You',
    icon: Sparkles,
    emoji: '✨',
    desc: 'Collaborative filtering + your taste',
    context: 'collaborative',
    accent: 'from-violet-500 to-fuchsia-500',
  },
  {
    key: 'trending',
    title: 'Trending Near You',
    icon: TrendingUp,
    emoji: '🔥',
    desc: 'Hot products in your city right now',
    context: 'trending',
    accent: 'from-orange-500 to-red-500',
  },
  {
    key: 'combos',
    title: 'Smart Combos',
    icon: Zap,
    emoji: '⚡',
    desc: 'Frequently bought together bundles',
    context: 'combos',
    accent: 'from-emerald-500 to-green-500',
  },
  {
    key: 'new',
    title: 'New For You',
    icon: Star,
    emoji: '🆕',
    desc: 'Fresh arrivals matching your categories',
    context: 'new-arrivals',
    accent: 'from-amber-500 to-yellow-500',
  },
  {
    key: 'time-based',
    title: 'Weekend Specials',
    icon: Flame,
    emoji: '🎉',
    desc: 'Time-based deals curated for you',
    context: 'time-based',
    accent: 'from-rose-500 to-pink-500',
  },
] as const

export default function ForYouPage() {
  const [loading, setLoading] = useState(true)
  const [cityName, setCityName] = useState('')
  
  const { data: session } = useSession()
  const navUser = session?.user ? { 
    ...session.user, 
    _id: session.user.id,
    role: session.user.role as any /* eslint-disable-line @typescript-eslint/no-explicit-any */
  } : null

  useEffect(() => {
    // Simulate loading delay for staggered aisles
    const timer = setTimeout(() => setLoading(false), 600)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&format=json`,
            )
            const data = await res.json()
            setCityName(
              data?.address?.city || data?.address?.town || data?.address?.state_district || '',
            )
          } catch {
            /* ignore */
          }
        },
        () => {},
      )
    }
  }, [])

  if (loading) {
    return (
      <div className="freshiby-luxe-page flex min-h-screen items-center justify-center pt-24">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-10 w-10 animate-spin text-emerald-400" />
          <p className="text-sm font-semibold text-white/50">
            Building your personalized aisles...
          </p>
        </div>
      </div>
    )
  }

  return (
    <>
      <Nav user={navUser} />
      <div className="freshiby-luxe-page min-h-screen px-4 pb-20 pt-24 sm:px-6">
        {/* Ambient background */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 top-[-120px] h-[520px] w-[520px] rounded-full bg-gradient-to-br from-violet-500/20 via-fuchsia-500/10 to-transparent blur-3xl" />
        <div className="absolute -right-48 top-10 h-[560px] w-[560px] rounded-full bg-gradient-to-br from-emerald-400/15 via-cyan-300/8 to-transparent blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-7xl space-y-10">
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
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-[0_18px_40px_-20px_rgba(139,92,246,0.5)]">
                  <Sparkles className="h-7 w-7 text-white" />
                </div>
                <div>
                  <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-white sm:text-4xl">
                    For You
                  </h1>
                  {cityName && (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-white/40">
                      <MapPin className="h-3 w-3" />
                      Personalized for {cityName}
                    </p>
                  )}
                </div>
              </div>
              <p className="mt-3 text-sm leading-7 text-[var(--freshiby-text-muted)]">
                AI-curated aisles built around your taste, purchase patterns, and city trends.
              </p>
            </div>

            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white/60 transition hover:bg-white/10"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>
          </div>
        </motion.header>

        {/* Aisle Quick Nav */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide"
        >
          {aisles.map((aisle) => {
            const Icon = aisle.icon
            return (
              <a
                key={aisle.key}
                href={`#aisle-${aisle.key}`}
                className="flex shrink-0 items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white/60 transition hover:bg-white/10 hover:text-white/80"
              >
                <Icon className="h-3.5 w-3.5" />
                {aisle.title}
              </a>
            )
          })}
        </motion.div>

        {/* Personalized Aisles */}
        {aisles.map((aisle, idx) => (
          <motion.section
            key={aisle.key}
            id={`aisle-${aisle.key}`}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 + idx * 0.08 }}
          >
            {/* Aisle Header */}
            <div className="mb-4 flex items-center gap-3">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${aisle.accent} shadow-sm`}
              >
                <aisle.icon className="h-5 w-5 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">
                  {aisle.emoji} {aisle.title}
                </h2>
                <p className="text-xs text-white/35">{aisle.desc}</p>
              </div>
            </div>

            {/* Recommendation Carousel */}
            <RecommendationCarousel
              title=""
              context={aisle.context}
              icon=""
              limit={12}
            />
          </motion.section>
        ))}

        {/* Cold Start Banner */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className={`${cardClass} text-center`}
        >
          <Sparkles className="mx-auto h-8 w-8 text-violet-400/50" />
          <h3 className="mt-3 text-base font-bold text-white/70">Getting smarter every day</h3>
          <p className="mt-2 text-xs text-white/35">
            The more you browse and order, the better your aisles get. Add items, upvote demands,
            and watch your For You page evolve.
          </p>
        </motion.div>
      </div>
    </div>
    </>
  )
}

'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import { ArrowLeft, Loader2, MapPin, Medal, Trophy, Users } from 'lucide-react'
import toast from 'react-hot-toast'

type LeaderboardResponse = {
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
    requestsSubmitted: number
    totalUpvotes: number
    totalPreorders: number
    fulfilledRequests: number
  }>
}

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value)

export default function DemandLeaderboardClient() {
  const searchParams = useSearchParams()
  const [city, setCity] = useState(searchParams.get('city') ?? '')
  const [area, setArea] = useState(searchParams.get('area') ?? '')
  const [data, setData] = useState<LeaderboardResponse | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams()
        if (city.trim()) params.set('city', city.trim())
        if (area.trim()) params.set('area', area.trim())
        const suffix = params.toString() ? `?${params}` : ''

        const res = await fetch(`/api/demand/leaderboard${suffix}`, {
          credentials: 'include',
          cache: 'no-store',
        })
        const payload = await res.json()
        if (!res.ok) throw new Error(payload.message || 'Failed to load leaderboard')
        setData(payload)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to load leaderboard')
      } finally {
        setLoading(false)
      }
    }

    void load()
  }, [city, area])

  const scopeLabel = area.trim() ? `${area.trim()}, ${city.trim() || 'your city'}` : city.trim() || 'all regions'

  return (
    <div className="space-y-6">
      <Link href="/demand" className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
        <ArrowLeft className="h-4 w-4" />
        Back to FreshPulse
      </Link>

      <motion.header initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className={cardClass}>
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
          FreshPulse Leaderboard
        </p>
        <h1 className="mt-2 text-4xl font-extrabold tracking-[-0.05em] text-[#052614] dark:text-white">
          Leaders in {scopeLabel}
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#335044] dark:text-white/60">
          Rank the strongest demand requests and the users driving the most useful signals in each city or area.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <input
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder="City"
            className="rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/30"
          />
          <input
            value={area}
            onChange={(event) => setArea(event.target.value)}
            placeholder="Area / colony"
            className="rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/30"
          />
        </div>
      </motion.header>

      {loading ? (
        <div className={`${cardClass} flex min-h-[30vh] items-center justify-center`}>
          <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
          <section className={cardClass}>
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" />
              <h2 className="text-2xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">Top requests</h2>
            </div>

            <div className="mt-5 space-y-3">
              {(data?.topRequests ?? []).length ? (
                data?.topRequests?.map((entry) => (
                  <Link
                    key={entry._id}
                    href={`/demand/${entry._id}`}
                    className="block rounded-[1.35rem] border border-white/30 bg-white/45 p-4 transition hover:-translate-y-0.5 hover:bg-white/60 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.05]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-200">
                          Rank #{entry.rank}
                        </p>
                        <p className="mt-2 text-lg font-bold text-[#052614] dark:text-white">{entry.productName}</p>
                        <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#6b8176] dark:text-white/40">
                          <MapPin className="h-3 w-3" />
                          {entry.area ? `${entry.area}, ${entry.city}` : entry.city}
                        </p>
                      </div>
                      <div className="text-right text-xs font-semibold text-[#335044] dark:text-white/55">
                        <p>{entry.score} score</p>
                        <p className="mt-1">{entry.preorderCount} lock-ins</p>
                      </div>
                    </div>
                  </Link>
                ))
              ) : (
                <div className="rounded-[1.35rem] border border-dashed border-white/30 bg-white/30 p-5 text-sm text-[#335044] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/45">
                  No ranked requests yet for this scope.
                </div>
              )}
            </div>
          </section>

          <section className={cardClass}>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-500" />
              <h2 className="text-2xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">Top contributors</h2>
            </div>

            <div className="mt-5 space-y-3">
              {(data?.topUsers ?? []).length ? (
                data?.topUsers?.map((entry) => (
                  <div key={entry.userId} className="rounded-[1.35rem] border border-white/30 bg-white/45 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-200">
                          <Medal className="h-3.5 w-3.5" />
                          Rank #{entry.rank}
                        </p>
                        <p className="mt-2 text-lg font-bold text-[#052614] dark:text-white">{entry.name}</p>
                        <p className="mt-1 text-xs text-[#6b8176] dark:text-white/40">
                          {entry.fulfilledRequests} fulfilled • {entry.totalUpvotes} upvotes • {entry.totalPreorders} lock-ins
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-200">
                        {money(entry.walletBalance)}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-[1.35rem] border border-dashed border-white/30 bg-white/30 p-5 text-sm text-[#335044] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/45">
                  No contributor data yet for this scope.
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

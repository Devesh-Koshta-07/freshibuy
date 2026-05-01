'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Crown, Hexagon, Loader2, Medal, Trophy } from 'lucide-react'

type LeaderEntry = {
  rank: number
  userId: string
  username: string
  totalDgp: number
  topCategory: string
}

export default function DgpLeaderboard() {
  const [leaders, setLeaders] = useState<LeaderEntry[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/pulse/leaderboard')
      const data = await res.json()
      setLeaders(data.leaders ?? [])
    } catch {
      setLeaders([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const rankIcon = (rank: number) => {
    if (rank === 1) return <Crown className="h-5 w-5 text-amber-400" />
    if (rank === 2) return <Medal className="h-5 w-5 text-gray-300" />
    if (rank === 3) return <Medal className="h-5 w-5 text-amber-600" />
    return <span className="text-sm font-bold text-white/30">#{rank}</span>
  }

  const rankBg = (rank: number) => {
    if (rank === 1) return 'border-amber-400/25 bg-gradient-to-r from-amber-500/10 to-yellow-500/5'
    if (rank === 2) return 'border-gray-300/15 bg-white/[0.04]'
    if (rank === 3) return 'border-amber-600/15 bg-amber-500/[0.03]'
    return 'border-white/6 bg-white/[0.02]'
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-violet-400" />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600">
          <Trophy className="h-6 w-6 text-white" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-white">DGP Leaderboard</h2>
          <p className="text-xs text-white/40">
            Top demand genome holders this quarter
          </p>
        </div>
      </div>

      {!leaders.length && (
        <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-10 text-center">
          <Hexagon className="mx-auto h-10 w-10 text-white/20" />
          <p className="mt-3 text-sm text-white/40">
            No DGP activity yet this quarter
          </p>
        </div>
      )}

      <div className="space-y-2">
        {leaders.map((entry, i) => (
          <motion.div
            key={entry.userId}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.04 }}
            className={`flex items-center gap-4 rounded-2xl border p-4 transition ${rankBg(entry.rank)}`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5">
              {rankIcon(entry.rank)}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-white">
                {entry.username}
              </p>
              <p className="text-xs text-white/35">
                Top: {entry.topCategory.replace(/^grocery\//, '').replace(/-/g, ' ')}
              </p>
            </div>

            <div className="text-right">
              <p className="text-lg font-extrabold text-violet-300">
                {entry.totalDgp.toLocaleString()}
              </p>
              <p className="text-[9px] font-bold uppercase tracking-wider text-white/25">
                DGP
              </p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

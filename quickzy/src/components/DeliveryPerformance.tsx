'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Award,
  Flame,
  Loader2,
  Rocket,
  ShieldCheck,
  Star,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react'

const cardClass =
  'relative overflow-hidden rounded-[1.75rem] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(28,43,28,0.96)_0%,rgba(15,26,15,0.98)_100%)] p-5 shadow-[0_24px_70px_-56px_rgba(0,0,0,0.45)] backdrop-blur-2xl'

type PerformanceData = {
  todayDeliveries: number
  weekDeliveries: number
  monthDeliveries: number
  avgRating: number
  cancellationsThisWeek: number
  streakDays: number
}

const bonuses = [
  {
    id: 'daily_10',
    icon: Flame,
    label: 'Daily Hustler',
    desc: '10+ deliveries today',
    reward: 50,
    target: 10,
    unit: 'deliveries',
    period: 'daily',
    accent: 'from-orange-500 to-red-500',
  },
  {
    id: 'rating_star',
    icon: Star,
    label: 'Rating Star',
    desc: 'Rating > 4.8 for 30 days',
    reward: 200,
    target: 4.8,
    unit: 'rating',
    period: 'monthly',
    accent: 'from-amber-500 to-yellow-500',
  },
  {
    id: 'zero_cancel',
    icon: ShieldCheck,
    label: 'Zero Cancellations',
    desc: 'No cancellations this week',
    reward: 100,
    target: 0,
    unit: 'cancellations',
    period: 'weekly',
    accent: 'from-emerald-500 to-green-500',
  },
  {
    id: 'century',
    icon: Trophy,
    label: 'Century Club',
    desc: '100+ deliveries this month',
    reward: 500,
    target: 100,
    unit: 'deliveries',
    period: 'monthly',
    accent: 'from-violet-500 to-purple-500',
  },
  {
    id: 'streak_7',
    icon: Zap,
    label: 'Week Warrior',
    desc: '7-day delivery streak',
    reward: 150,
    target: 7,
    unit: 'days',
    period: 'streak',
    accent: 'from-blue-500 to-cyan-500',
  },
  {
    id: 'speed_demon',
    icon: Rocket,
    label: 'Speed Demon',
    desc: 'Average delivery < 20 min today',
    reward: 75,
    target: 20,
    unit: 'minutes',
    period: 'daily',
    accent: 'from-rose-500 to-pink-500',
  },
] as const

const money = (v: number) => `₹${v}`

export default function DeliveryPerformance() {
  const [data, setData] = useState<PerformanceData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchPerformance = async () => {
      try {
        const res = await fetch('/api/delivery/earnings', { credentials: 'include' })
        const json = await res.json()
        if (res.ok) {
          setData({
            todayDeliveries: json.periods?.today?.totalOrders ?? 0,
            weekDeliveries: json.periods?.sevenDays?.totalOrders ?? 0,
            monthDeliveries: json.periods?.lifetime?.totalOrders ?? 0,
            avgRating: 4.7, // Would come from a separate endpoint
            cancellationsThisWeek: 0,
            streakDays: 3,
          })
        }
      } catch {
        /* silently fail */
      } finally {
        setLoading(false)
      }
    }
    void fetchPerformance()
  }, [])

  const getProgress = (bonus: (typeof bonuses)[number]): number => {
    if (!data) return 0
    switch (bonus.id) {
      case 'daily_10':
        return Math.min(100, (data.todayDeliveries / bonus.target) * 100)
      case 'rating_star':
        return Math.min(100, (data.avgRating / bonus.target) * 100)
      case 'zero_cancel':
        return data.cancellationsThisWeek === 0 ? 100 : 0
      case 'century':
        return Math.min(100, (data.monthDeliveries / bonus.target) * 100)
      case 'streak_7':
        return Math.min(100, (data.streakDays / bonus.target) * 100)
      default:
        return 0
    }
  }

  const getCurrentValue = (bonus: (typeof bonuses)[number]): string => {
    if (!data) return '0'
    switch (bonus.id) {
      case 'daily_10':
        return `${data.todayDeliveries}/${bonus.target}`
      case 'rating_star':
        return `${data.avgRating}/${bonus.target}`
      case 'zero_cancel':
        return data.cancellationsThisWeek === 0 ? '✓' : `${data.cancellationsThisWeek} this week`
      case 'century':
        return `${data.monthDeliveries}/${bonus.target}`
      case 'streak_7':
        return `${data.streakDays}/${bonus.target} days`
      default:
        return ''
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-400/40" />
      </div>
    )
  }

  const totalPossible = bonuses.reduce((s, b) => s + b.reward, 0)
  const earned = bonuses.reduce((s, b) => (getProgress(b) >= 100 ? s + b.reward : s), 0)

  return (
    <section className="space-y-5">
      {/* Header Card */}
      <div className={cardClass}>
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 10% 0%, rgba(245,158,11,0.15), transparent 50%)',
          }}
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 shadow-[0_14px_30px_-16px_rgba(245,158,11,0.5)]">
              <Award className="h-6 w-6 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Performance Bonuses</h2>
              <p className="text-xs text-white/40">
                Earn up to {money(totalPossible)} in bonuses this cycle
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">
                Earned
              </p>
              <p className="text-xl font-extrabold tabular-nums text-emerald-400">
                {money(earned)}
              </p>
            </div>
            <div className="h-10 w-px bg-white/10" />
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">
                Possible
              </p>
              <p className="text-xl font-extrabold tabular-nums text-white/50">
                {money(totalPossible)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bonus Cards Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {bonuses.map((bonus, idx) => {
          const progress = getProgress(bonus)
          const achieved = progress >= 100
          const Icon = bonus.icon
          return (
            <motion.div
              key={bonus.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className={`${cardClass} ${achieved ? 'border-emerald-500/25' : ''}`}
            >
              <div className="relative">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${bonus.accent} ${achieved ? '' : 'opacity-60'}`}
                    >
                      <Icon className="h-5 w-5 text-white" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white">{bonus.label}</p>
                      <p className="mt-0.5 text-[11px] text-white/35">{bonus.desc}</p>
                    </div>
                  </div>
                  {achieved && (
                    <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-bold text-emerald-300">
                      ✓ EARNED
                    </span>
                  )}
                </div>

                {/* Progress Bar */}
                <div className="mt-4">
                  <div className="flex items-center justify-between text-[10px] text-white/30">
                    <span className="tabular-nums">{getCurrentValue(bonus)}</span>
                    <span className="font-bold text-amber-300">{money(bonus.reward)}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/8">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1], delay: idx * 0.05 }}
                      className={`h-full rounded-full bg-gradient-to-r ${bonus.accent}`}
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          )
        })}
      </div>
    </section>
  )
}

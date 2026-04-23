'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Users, Clock, Tag, TrendingUp, Loader2, ShoppingBag, Sparkles, MapPin,
  ChevronRight, Zap,
} from 'lucide-react'
import toast from 'react-hot-toast'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import Nav from '@/components/Nav'

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

type GroupBuyItem = {
  _id: string
  productName: string
  category: string
  city: string
  targetQuantity: number
  currentQuantity: number
  originalPrice: number
  groupPrice: number
  discountPercent: number
  status: 'pending' | 'active' | 'fulfilled' | 'expired'
  expiresAt: string
  participants: { user: string; quantity: number }[]
  demandRequest?: {
    photoUrl?: string
    upvoteCount?: number
  }
}

export default function GroupBuyPage() {
  const [events, setEvents] = useState<GroupBuyItem[]>([])
  const [loading, setLoading] = useState(true)
  const [joiningId, setJoiningId] = useState<string | null>(null)

  const { data: session } = useSession()
  const navUser = session?.user ? { 
    ...session.user, 
    _id: session.user.id,
    role: session.user.role as any
  } : null

  const loadEvents = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/demand/group-buy?status=active&limit=20', { credentials: 'include' })
      const data = await res.json()
      if (res.ok) setEvents(data.items || [])
    } catch {
      toast.error('Failed to load group buys')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadEvents()
  }, [loadEvents])

  const handleJoin = async (id: string) => {
    setJoiningId(id)
    try {
      const res = await fetch(`/api/demand/group-buy/${id}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ quantity: 1 }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message)
      toast.success(data.message || 'Joined!')
      void loadEvents()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to join')
    } finally {
      setJoiningId(null)
    }
  }

  const getTimeLeft = (expiresAt: string) => {
    const diff = new Date(expiresAt).getTime() - Date.now()
    if (diff <= 0) return 'Expired'
    const hours = Math.floor(diff / (1000 * 60 * 60))
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
    if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h left`
    return `${hours}h ${mins}m left`
  }

  return (
    <>
      <Nav user={navUser} />
      <div className="freshiby-luxe-page min-h-screen px-4 pb-20 pt-28 sm:px-6">
        <div className="mx-auto max-w-4xl space-y-8">
        {/* Hero */}
        <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-violet-500 to-purple-600 shadow-[0_18px_50px_-20px_rgba(139,92,246,0.6)]">
            <Users className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] text-[#052614] dark:text-white sm:text-5xl">
            Group Buy
          </h1>
          <p className="mt-3 text-base text-[#335044] dark:text-white/60">
            Join forces with other shoppers for <span className="font-bold text-violet-600 dark:text-violet-300">bulk pricing</span> on high-demand products.
          </p>
        </motion.header>

        {/* How it works */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className={`${cardClass} !p-5`}
        >
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="h-4 w-4 text-violet-500" />
            <span className="text-xs font-bold uppercase tracking-[0.15em] text-[#6b8176] dark:text-white/40">How it works</span>
          </div>
          <div className="grid grid-cols-3 gap-4 text-center">
            {[
              { step: '1', label: '50+ want it', desc: 'Demand reaches threshold', icon: TrendingUp },
              { step: '2', label: 'Group forms', desc: 'Join & pick quantity', icon: Users },
              { step: '3', label: 'Bulk price', desc: 'Save up to 40%', icon: Tag },
            ].map((item) => (
              <div key={item.step} className="flex flex-col items-center gap-1.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300">
                  <item.icon className="h-5 w-5" />
                </div>
                <p className="text-xs font-bold text-[#052614] dark:text-white">{item.label}</p>
                <p className="text-[10px] text-[#6b8176] dark:text-white/35">{item.desc}</p>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Events */}
        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-violet-500" />
          </div>
        ) : events.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className={`${cardClass} py-16 text-center`}
          >
            <ShoppingBag className="mx-auto h-12 w-12 text-violet-300/40" />
            <p className="mt-4 text-lg font-semibold text-[#335044] dark:text-white/50">
              No active group buys right now
            </p>
            <p className="mt-1 text-sm text-[#6b8176] dark:text-white/35">
              Upvote products on FreshPulse — group buys launch when 50+ people want the same item.
            </p>
            <Link
              href="/demand"
              className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-violet-500 px-6 py-3 text-sm font-bold text-white shadow-[0_14px_32px_-16px_rgba(139,92,246,0.5)] transition hover:-translate-y-0.5"
            >
              <TrendingUp className="h-4 w-4" />
              Browse FreshPulse
              <ChevronRight className="h-4 w-4" />
            </Link>
          </motion.div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2">
            <AnimatePresence>
              {events.map((event, i) => {
                const progress = Math.min(100, (event.currentQuantity / event.targetQuantity) * 100)
                const timeLeft = getTimeLeft(event.expiresAt)
                const isJoining = joiningId === event._id

                return (
                  <motion.div
                    key={event._id}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className={`${cardClass} relative overflow-hidden`}
                  >
                    {/* Discount badge */}
                    {event.discountPercent > 0 && (
                      <div className="absolute right-4 top-4 rounded-full bg-gradient-to-r from-emerald-500 to-green-500 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-[0_6px_16px_-6px_rgba(34,197,94,0.5)]">
                        {event.discountPercent}% OFF
                      </div>
                    )}

                    {/* Product */}
                    <div className="mb-3">
                      <h3 className="text-base font-bold text-[#052614] dark:text-white pr-16">
                        {event.productName}
                      </h3>
                      <div className="mt-1 flex items-center gap-3 text-xs text-[#6b8176] dark:text-white/40">
                        <span className="flex items-center gap-1">
                          <Tag className="h-3 w-3" />
                          {event.category}
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {event.city}
                        </span>
                      </div>
                    </div>

                    {/* Pricing */}
                    <div className="mb-4 flex items-baseline gap-2">
                      <span className="text-2xl font-extrabold text-[#052614] dark:text-white">
                        ₹{event.groupPrice}
                      </span>
                      <span className="text-sm text-[#6b8176] line-through dark:text-white/30">
                        ₹{event.originalPrice}
                      </span>
                    </div>

                    {/* Progress */}
                    <div className="mb-2">
                      <div className="flex justify-between text-[11px] font-semibold text-[#335044] dark:text-white/50">
                        <span>{event.currentQuantity} joined</span>
                        <span>{event.targetQuantity} target</span>
                      </div>
                      <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-violet-100/50 dark:bg-white/8">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${progress}%` }}
                          transition={{ duration: 0.8, ease: 'easeOut' }}
                          className="h-full rounded-full bg-gradient-to-r from-violet-500 to-purple-500 shadow-[0_0_12px_rgba(139,92,246,0.4)]"
                        />
                      </div>
                    </div>

                    {/* Time + Join */}
                    <div className="flex items-center justify-between pt-2">
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                        <Clock className="h-3 w-3" />
                        {timeLeft}
                      </span>
                      <button
                        onClick={() => handleJoin(event._id)}
                        disabled={isJoining}
                        className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-500 to-purple-600 px-4 py-2 text-xs font-bold text-white shadow-[0_10px_24px_-10px_rgba(139,92,246,0.5)] transition hover:-translate-y-0.5 disabled:opacity-60"
                      >
                        {isJoining ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Zap className="h-3.5 w-3.5" />
                        )}
                        Join Group
                      </button>
                    </div>
                  </motion.div>
                )
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
    </>
  )
}

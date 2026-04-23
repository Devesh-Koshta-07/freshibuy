'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Rocket, Loader2, Pause, Play, XCircle, Sparkles, TrendingUp, DollarSign,
  Zap, Target, Search, Eye,
} from 'lucide-react'
import toast from 'react-hot-toast'

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

type Boost = {
  _id: string
  dailyBudget: number
  totalBudget: number
  spent: number
  durationDays: number
  startDate: string
  endDate: string
  status: 'active' | 'paused' | 'completed' | 'exhausted'
  boostType?: string
  targetCategory?: string
  targetCity?: string
  demandRequest?: {
    productName: string
    category: string
    city: string
    upvoteCount: number
  }
}

const statusColors: Record<string, string> = {
  active: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200',
  paused: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200',
  completed: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-white/50',
  exhausted: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-200',
}

const BOOST_TYPES = [
  {
    id: 'trending_spotlight',
    label: 'Trending Spotlight',
    icon: Zap,
    desc: 'Feature your products at the top of trending demand signals',
    price: '₹49/day',
    color: 'from-orange-500 to-amber-500',
    shadow: 'rgba(249,115,22,0.4)',
  },
  {
    id: 'category_banner',
    label: 'Category Banner',
    icon: Target,
    desc: 'Show a prominent banner in your product category pages',
    price: '₹79/day',
    color: 'from-violet-500 to-fuchsia-500',
    shadow: 'rgba(139,92,246,0.4)',
  },
  {
    id: 'search_priority',
    label: 'Search Priority',
    icon: Search,
    desc: 'Your products rank higher in search results and suggestions',
    price: '₹99/day',
    color: 'from-emerald-500 to-teal-500',
    shadow: 'rgba(16,185,129,0.4)',
  },
] as const

export default function AdminBoostsPage() {
  const [boosts, setBoosts] = useState<Boost[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [selectedType, setSelectedType] = useState<string>('')
  const [createForm, setCreateForm] = useState({
    dailyBudget: '50',
    durationDays: '7',
    targetCategory: '',
    targetCity: '',
  })
  const [creating, setCreating] = useState(false)

  const loadBoosts = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/demand/boost?limit=50', { credentials: 'include' })
      const data = await res.json()
      if (res.ok) setBoosts(data.items || [])
    } catch {
      toast.error('Failed to load boosts')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void loadBoosts() }, [loadBoosts])

  const toggleBoost = async (boostId: string, action: 'pause' | 'resume') => {
    try {
      const res = await fetch(`/api/demand/boost/${boostId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message)
      toast.success(`Boost ${action}d!`)
      void loadBoosts()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Action failed')
    }
  }

  const cancelBoost = async (boostId: string) => {
    try {
      const res = await fetch(`/api/demand/boost/${boostId}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message)
      toast.success('Boost cancelled')
      void loadBoosts()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Cancel failed')
    }
  }

  const handleCreateBoost = async () => {
    if (!selectedType) {
      toast.error('Select a boost type')
      return
    }
    setCreating(true)
    try {
      const dailyBudget = Number(createForm.dailyBudget) || 50
      const durationDays = Number(createForm.durationDays) || 7
      const totalBudget = dailyBudget * durationDays

      const res = await fetch('/api/demand/boost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          boostType: selectedType,
          dailyBudget,
          durationDays,
          totalBudget,
          targetCategory: createForm.targetCategory || undefined,
          targetCity: createForm.targetCity || undefined,
          paymentMethod: 'stripe',
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message)

      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl
      } else {
        toast.success('Boost campaign created!')
        setShowCreate(false)
        setSelectedType('')
        void loadBoosts()
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to create boost')
    } finally {
      setCreating(false)
    }
  }

  const totalSpent = boosts.reduce((sum, b) => sum + (b.spent || 0), 0)
  const activeCount = boosts.filter((b) => b.status === 'active').length

  return (
    <div className="space-y-8">
      <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">
          Demand Boosts
        </h1>
        <p className="mt-2 text-sm text-[#335044] dark:text-white/60">
          Boost your store&apos;s visibility on popular demand requests and search results.
        </p>
      </motion.header>

      {/* Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Active Boosts', value: activeCount, icon: Rocket },
          { label: 'Total Campaigns', value: boosts.length, icon: Sparkles },
          { label: 'Total Spent', value: `₹${totalSpent}`, icon: DollarSign },
        ].map((stat, i) => (
          <motion.div key={stat.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className={cardClass}>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#6b8176] dark:text-white/40">{stat.label}</span>
              <stat.icon className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#052614] dark:text-white">{stat.value}</p>
          </motion.div>
        ))}
      </div>

      {/* Boost Types */}
      <section>
        <h2 className="mb-4 text-lg font-bold text-[#052614] dark:text-white">Choose a Boost Type</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {BOOST_TYPES.map((bt) => {
            const Icon = bt.icon
            const selected = selectedType === bt.id
            return (
              <motion.button
                key={bt.id}
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => { setSelectedType(bt.id); setShowCreate(true) }}
                className={`${cardClass} text-left transition ${selected ? 'ring-2 ring-emerald-500' : ''}`}
              >
                <div className={`mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${bt.color}`}>
                  <Icon className="h-5 w-5 text-white" />
                </div>
                <h3 className="text-base font-bold text-[#052614] dark:text-white">{bt.label}</h3>
                <p className="mt-1 text-xs text-[#6b8176] dark:text-white/45">{bt.desc}</p>
                <p className="mt-3 text-sm font-bold text-emerald-600 dark:text-emerald-300">{bt.price}</p>
              </motion.button>
            )
          })}
        </div>
      </section>

      {/* Create Campaign Form */}
      <AnimatePresence>
        {showCreate && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className={`${cardClass} space-y-5`}>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#052614] dark:text-white">
                  Create {BOOST_TYPES.find((t) => t.id === selectedType)?.label} Campaign
                </h2>
                <button onClick={() => setShowCreate(false)} className="text-white/40 hover:text-white/60">
                  <XCircle className="h-5 w-5" />
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                    Daily Budget (₹)
                  </label>
                  <input
                    type="number"
                    min={10}
                    value={createForm.dailyBudget}
                    onChange={(e) => setCreateForm((c) => ({ ...c, dailyBudget: e.target.value }))}
                    className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] dark:border-white/10 dark:bg-white/5 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                    Duration (days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={createForm.durationDays}
                    onChange={(e) => setCreateForm((c) => ({ ...c, durationDays: e.target.value }))}
                    className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] dark:border-white/10 dark:bg-white/5 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                    Target Category (optional)
                  </label>
                  <input
                    value={createForm.targetCategory}
                    onChange={(e) => setCreateForm((c) => ({ ...c, targetCategory: e.target.value }))}
                    placeholder="e.g. Dairy & Eggs"
                    className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] dark:border-white/10 dark:bg-white/5 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                    Target City (optional)
                  </label>
                  <input
                    value={createForm.targetCity}
                    onChange={(e) => setCreateForm((c) => ({ ...c, targetCity: e.target.value }))}
                    placeholder="e.g. Gwalior"
                    className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] dark:border-white/10 dark:bg-white/5 dark:text-white"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-200/40 bg-emerald-50/40 p-4 dark:border-emerald-500/15 dark:bg-emerald-500/5">
                <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                  Total: ₹{(Number(createForm.dailyBudget) || 0) * (Number(createForm.durationDays) || 0)}
                </p>
                <p className="mt-1 text-xs text-emerald-700/70 dark:text-emerald-300/60">
                  Payment processed via Stripe. Funds go directly to the Freshiby platform.
                </p>
              </div>

              <button
                onClick={() => void handleCreateBoost()}
                disabled={creating}
                className="w-full rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 py-3.5 text-sm font-bold text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] transition hover:-translate-y-0.5 disabled:opacity-60"
              >
                {creating ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : 'Pay & Launch Campaign'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Campaign list */}
      <section>
        <h2 className="mb-4 text-lg font-bold text-[#052614] dark:text-white">Your Campaigns</h2>
        {loading ? (
          <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-emerald-500" /></div>
        ) : boosts.length === 0 ? (
          <div className={`${cardClass} py-16 text-center`}>
            <Eye className="mx-auto h-12 w-12 text-emerald-300/40" />
            <p className="mt-4 text-lg font-semibold text-[#335044] dark:text-white/50">No campaigns yet</p>
            <p className="mt-1 text-sm text-[#6b8176] dark:text-white/35">
              Select a boost type above to create your first campaign.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <AnimatePresence>
              {boosts.map((boost) => (
                <motion.div
                  key={boost._id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -50 }}
                  className={cardClass}
                >
                  <div className="mb-3 flex items-start justify-between">
                    <div>
                      <p className="text-base font-bold text-[#052614] dark:text-white">
                        {boost.demandRequest?.productName || 'Boost Campaign'}
                      </p>
                      <p className="mt-0.5 text-xs text-[#6b8176] dark:text-white/40">
                        {boost.boostType?.replace(/_/g, ' ')?.replace(/\b\w/g, (c) => c.toUpperCase()) ?? 'Standard'}
                        {boost.demandRequest?.category && ` · ${boost.demandRequest.category}`}
                        {boost.demandRequest?.city && ` · ${boost.demandRequest.city}`}
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${statusColors[boost.status]}`}>
                      {boost.status}
                    </span>
                  </div>

                  <div className="mb-3">
                    <div className="flex justify-between text-xs text-[#6b8176] dark:text-white/40">
                      <span>₹{boost.spent} spent</span>
                      <span>₹{boost.totalBudget} budget</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-emerald-100/50 dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-green-400 transition-all"
                        style={{ width: `${Math.min(100, (boost.spent / boost.totalBudget) * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="text-xs text-[#6b8176] dark:text-white/40">
                    ₹{boost.dailyBudget}/day · {boost.durationDays} days ·{' '}
                    {new Date(boost.startDate).toLocaleDateString('en-IN')} – {new Date(boost.endDate).toLocaleDateString('en-IN')}
                  </div>

                  {(boost.status === 'active' || boost.status === 'paused') && (
                    <div className="mt-4 flex gap-2 border-t border-black/5 pt-3 dark:border-white/10">
                      {boost.status === 'active' ? (
                        <button onClick={() => toggleBoost(boost._id, 'pause')} className="flex items-center gap-1 rounded-xl bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300">
                          <Pause className="h-3.5 w-3.5" /> Pause
                        </button>
                      ) : (
                        <button onClick={() => toggleBoost(boost._id, 'resume')} className="flex items-center gap-1 rounded-xl bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300">
                          <Play className="h-3.5 w-3.5" /> Resume
                        </button>
                      )}
                      <button onClick={() => cancelBoost(boost._id)} className="flex items-center gap-1 rounded-xl bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-500/20 dark:text-red-300">
                        <XCircle className="h-3.5 w-3.5" /> Cancel
                      </button>
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </section>
    </div>
  )
}

'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { BarChart3, Loader2, TrendingUp, MapPin, Flame, Target, AlertTriangle } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import toast from 'react-hot-toast'

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(119,26,19,0.35)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

const CHART_COLORS = ['#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#3b82f6', '#ec4899', '#14b8a6', '#f97316']

export default function DemandGraphPage() {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/superadmin/demand-graph', { credentials: 'include' })
      .then((r) => r.json())
      .then(setData)
      .catch(() => toast.error('Failed to load demand data'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-red-400" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 pb-16 sm:px-6">
      <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-[#2e0a0a] dark:text-white">Demand Intelligence</h1>
        <p className="mt-2 text-sm text-[#6b3a3a] dark:text-white/60">
          Platform-wide demand map with category/city breakdown, fulfillment rates, and velocity tracking.
        </p>
      </motion.header>

      {/* Summary stats */}
      <div className="grid gap-4 sm:grid-cols-4">
        {[
          { label: 'Total Requests', value: data?.summary?.total ?? 0, icon: TrendingUp },
          { label: 'Fulfilled', value: data?.summary?.fulfilled ?? 0, icon: Target },
          { label: 'Open', value: data?.summary?.open ?? 0, icon: Flame },
          { label: 'Fulfillment Rate', value: `${data?.summary?.fulfillmentRate ?? 0}%`, icon: BarChart3 },
        ].map((stat, i) => (
          <motion.div key={stat.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className={cardClass}>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#6b3a3a] dark:text-white/40">{stat.label}</span>
              <stat.icon className="h-4 w-4 text-red-400" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#2e0a0a] dark:text-white">
              {typeof stat.value === 'number' ? stat.value.toLocaleString('en-IN') : stat.value}
            </p>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Demand by City */}
        <div className={cardClass}>
          <div className="mb-4 flex items-center gap-2">
            <MapPin className="h-4 w-4 text-red-400" />
            <h2 className="text-base font-bold text-[#2e0a0a] dark:text-white">Demand by City</h2>
          </div>
          {(data?.demandByCity || []).length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={(data?.demandByCity || []).slice(0, 10)}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                <XAxis dataKey="_id" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="totalUpvotes" fill="#ef4444" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="py-12 text-center text-sm text-[#6b3a3a] dark:text-white/40">No city data yet.</p>
          )}
        </div>

        {/* Demand by Category */}
        <div className={cardClass}>
          <div className="mb-4 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-red-400" />
            <h2 className="text-base font-bold text-[#2e0a0a] dark:text-white">Demand by Category</h2>
          </div>
          {(data?.demandByCategory || []).length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={(data?.demandByCategory || []).slice(0, 8)}
                  dataKey="count"
                  nameKey="_id"
                  cx="50%"
                  cy="50%"
                  outerRadius={100}
                  label={({ name, percent }: any) => `${name || ''} (${((percent || 0) * 100).toFixed(0)}%)`}
                >
                  {(data?.demandByCategory || []).slice(0, 8).map((_: any, i: number) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p className="py-12 text-center text-sm text-[#6b3a3a] dark:text-white/40">No category data yet.</p>
          )}
        </div>
      </div>

      {/* Unfulfilled high demand */}
      {(data?.unfulfilledHighDemand || []).length > 0 && (
        <div className={`${cardClass} border-amber-200/40 dark:border-amber-400/10`}>
          <div className="mb-4 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <h2 className="text-base font-bold text-[#2e0a0a] dark:text-white">Unfulfilled High Demand (50+ votes)</h2>
          </div>
          <div className="space-y-2">
            {data.unfulfilledHighDemand.map((item: any) => (
              <div key={item._id} className="flex items-center justify-between rounded-xl bg-amber-50/40 px-4 py-2.5 dark:bg-amber-500/5">
                <div>
                  <p className="text-sm font-semibold text-[#2e0a0a] dark:text-white">{item.productName}</p>
                  <p className="text-xs text-[#6b3a3a] dark:text-white/40">{item.category} · {item.city}</p>
                </div>
                <span className="rounded-full bg-amber-200/60 px-3 py-1 text-xs font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
                  {item.upvoteCount} votes
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* High velocity */}
      {(data?.highVelocity || []).length > 0 && (
        <div className={cardClass}>
          <div className="mb-4 flex items-center gap-2">
            <Flame className="h-4 w-4 text-orange-500" />
            <h2 className="text-base font-bold text-[#2e0a0a] dark:text-white">Highest Velocity (Last 24h)</h2>
          </div>
          <div className="space-y-2">
            {data.highVelocity.map((item: any) => (
              <div key={item._id} className="flex items-center justify-between rounded-xl bg-orange-50/40 px-4 py-2.5 dark:bg-orange-500/5">
                <p className="text-sm font-semibold text-[#2e0a0a] dark:text-white">{item.productName}</p>
                <span className="text-xs font-bold text-orange-600 dark:text-orange-300">{item.upvoteCount} votes</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

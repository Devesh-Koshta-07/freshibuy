'use client'

import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import { Clock, Loader2, Package, Sparkles, Store, TrendingUp, Wallet, type LucideIcon } from 'lucide-react'

import Nav from '@/components/Nav'
import { useSellerWorkspace } from '@/hooks/useSellerWorkspace'
import type { IUser } from '@/redux/userSlice'

const money = (amount: number) => `${'\u20B9'}${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.max(0, amount))}`

function SummaryCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: LucideIcon
  label: string
  value: string
  hint: string
}) {
  return (
    <div className="freshiby-luxe-panel p-5">
      <div className="relative z-[1] flex items-start justify-between gap-4">
        <div>
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.26em] text-white/36">{label}</p>
          <p className="mt-3 text-3xl font-bold tracking-[-0.05em] text-white">{value}</p>
          <p className="mt-2 text-sm text-white/48">{hint}</p>
        </div>
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-orange-300/16 bg-orange-400/10 text-orange-100 shadow-[0_20px_44px_-28px_rgba(255,132,0,0.58)]">
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  )
}

export default function SellerDashboardClient({ user }: { user: IUser }) {
  const reduceMotion = useReducedMotion()
  const { earnings, loading, loadAll, stats } = useSellerWorkspace()

  const listedProducts = stats.approvedRequests
  const sellingProducts = stats.sellingProducts
  const pendingApprovals = stats.pendingRequests
  const recentEarnings = earnings.slice(0, 6)

  return (
    <div className="freshiby-luxe-page">
      <Nav user={user} />

      <main className="mx-auto w-[92%] max-w-7xl pb-24 pt-24 sm:pt-28">
        <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="text-[0.78rem] font-semibold uppercase tracking-[0.3em] text-emerald-300/88">Freshiby marketplace</p>
            <h1 className="mt-3 text-4xl font-bold tracking-[-0.05em] text-white sm:text-[3.35rem]">Seller Dashboard</h1>
            <p className="mt-3 text-sm leading-8 text-white/56 sm:text-[1.03rem]">
              Track earnings, performance, and active listings in one premium control room. Add new products from My Account when you are ready to grow.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href="/user/account" className="freshiby-luxe-chip text-sm font-semibold text-white/80">
              <Package className="h-4 w-4 text-orange-200/80" />
              My Account
            </Link>
            <button type="button" onClick={() => void loadAll()} className="freshiby-luxe-chip text-sm font-semibold text-white/72">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-emerald-300" />}
              Refresh dashboard
            </button>
          </div>
        </header>

        <section className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <SummaryCard icon={Wallet} label="Total earnings" value={money(stats.totalEarnings)} hint="Lifetime seller share collected." />
          <SummaryCard icon={Store} label="Listed products" value={String(listedProducts)} hint="Approved products visible in stores." />
          <SummaryCard icon={TrendingUp} label="Selling now" value={String(sellingProducts)} hint="Products already generating orders." />
          <SummaryCard icon={Clock} label="Pending review" value={String(pendingApprovals)} hint="Requests still waiting on store approval." />
        </section>

        <div className="mt-8 grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          <section className="freshiby-luxe-panel-strong p-6 sm:p-7">
            <div className="relative z-[1]">
              <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-orange-200/80">Performance</p>
                  <h2 className="mt-2 text-2xl font-bold tracking-[-0.04em] text-white">Marketplace overview</h2>
                </div>
                <span className="freshiby-luxe-chip text-xs font-semibold text-white/58">Acceptance rate {stats.requestAcceptanceRate}%</span>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-[24px] border border-white/10 bg-white/[0.04] p-5 shadow-[0_20px_48px_-36px_rgba(0,0,0,0.72)]">
                  <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-white/34">Gross merchandise</p>
                  <p className="mt-3 text-3xl font-bold tracking-[-0.05em] text-white">{money(stats.grossRevenue)}</p>
                  <p className="mt-2 text-sm text-white/48">The total customer value generated by your sold items.</p>
                </div>

                <div className="rounded-[24px] border border-white/10 bg-white/[0.04] p-5 shadow-[0_20px_48px_-36px_rgba(0,0,0,0.72)]">
                  <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-white/34">Connected stores</p>
                  <p className="mt-3 text-3xl font-bold tracking-[-0.05em] text-white">{stats.connectedStores}</p>
                  <p className="mt-2 text-sm text-white/48">Store relationships available for pitching and listing new products.</p>
                </div>

                <div className="rounded-[24px] border border-white/10 bg-white/[0.04] p-5 shadow-[0_20px_48px_-36px_rgba(0,0,0,0.72)] md:col-span-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="freshiby-luxe-chip text-xs font-semibold text-emerald-100/85">{stats.totalRequests} requests submitted</span>
                    <span className="freshiby-luxe-chip text-xs font-semibold text-white/58">{stats.approvedRequests} approved</span>
                    <span className="freshiby-luxe-chip text-xs font-semibold text-white/58">{stats.rejectedRequests} rejected</span>
                  </div>
                  <p className="mt-4 text-sm leading-7 text-white/54">
                    Use My Account to add more products, upload stronger product images, and push your approval rate higher over time.
                  </p>
                  <motion.div whileHover={reduceMotion ? undefined : { y: -1 }} whileTap={reduceMotion ? undefined : { scale: 0.985 }}>
                    <Link
                      href="/user/account"
                      className="mt-5 inline-flex h-11 items-center justify-center rounded-[18px] bg-gradient-to-r from-orange-500 to-orange-400 px-5 text-sm font-semibold text-white shadow-[0_22px_48px_-26px_rgba(255,132,0,0.6)]"
                    >
                      Open My Account
                    </Link>
                  </motion.div>
                </div>
              </div>
            </div>
          </section>

          <section className="freshiby-luxe-panel p-6 sm:p-7">
            <div className="relative z-[1]">
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-emerald-200/76">Recent earnings</p>
                  <h2 className="mt-2 text-2xl font-bold tracking-[-0.04em] text-white">Payout activity</h2>
                </div>
                <span className="freshiby-luxe-chip text-xs font-semibold text-white/58">{recentEarnings.length} recent items</span>
              </div>

              <div className="space-y-3">
                {recentEarnings.length ? (
                  recentEarnings.map((entry) => (
                    <div key={entry._id} className="rounded-[22px] border border-white/10 bg-white/[0.04] px-4 py-4 shadow-[0_20px_44px_-34px_rgba(0,0,0,0.72)]">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="truncate text-base font-semibold text-white">{entry.grocery?.name || 'Product sale'}</p>
                          <p className="mt-1 text-sm text-white/46">
                            Qty {entry.quantity || 0} | Status {(entry.payoutStatus || 'processing').replace(/_/g, ' ')}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-bold tracking-[-0.03em] text-white">{money(entry.sellerShare || 0)}</p>
                          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-emerald-200/72">Your share</p>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-between text-xs text-white/36">
                        <span>Total item value {money(entry.itemTotal || 0)}</span>
                        <span>{entry.createdAt ? new Date(entry.createdAt).toLocaleDateString('en-IN') : 'Recent'}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-[24px] border border-white/10 bg-white/[0.04] px-5 py-14 text-center text-sm text-white/48">
                    No earnings yet. Once orders start flowing, your payouts will appear here automatically.
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
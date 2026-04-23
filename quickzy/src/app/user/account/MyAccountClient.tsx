'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowRight,
  Bell,
  Crown,
  Loader2,
  Package,
  Save,
  Sparkles,
  UserCircle2,
  Wallet,
} from 'lucide-react'
import toast from 'react-hot-toast'

import Nav from '@/components/Nav'
import type { IUser } from '@/redux/userSlice'

const safeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
const money = (amount: number) =>
  `${'\u20B9'}${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.max(0, amount))}`

const formatDate = (value?: string | Date | null) => {
  if (!value) return 'Not available'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not available'
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

const formatRelativeDate = (value?: string | Date | null) => {
  if (!value) return 'Just now'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Just now'

  const diffMs = Date.now() - date.getTime()
  const minutes = Math.max(1, Math.floor(diffMs / 60000))
  if (minutes < 60) return `${minutes}m ago`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`

  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`

  return formatDate(date)
}

type ProfileData = {
  _id: string
  name: string | null
  email: string
  mobile: string | null
  role: string
  createdAt?: string
}

type WalletTransaction = {
  _id?: string
  type: 'credit' | 'debit'
  amount: number
  reason: string
  createdAt: string
  expiresAt?: string | null
}

type WalletHistory = {
  balance: number
  transactions: WalletTransaction[]
  total: number
}

type ProStatus = {
  isPro: boolean
  pro?: {
    startDate: string
    endDate: string
    creditMultiplier: number
  } | null
}

type NotificationItem = {
  _id: string
  title?: string
  message?: string
  href?: string
  readAt?: string | null
  createdAt?: string
}

function StatCard({
  label,
  value,
  hint,
}: {
  label: string
  value: string
  hint: string
}) {
  return (
    <div className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4 shadow-[0_20px_44px_-34px_rgba(0,0,0,0.72)]">
      <p className="text-[0.7rem] font-semibold uppercase tracking-[0.24em] text-white/36">{label}</p>
      <p className="mt-3 text-2xl font-bold tracking-[-0.04em] text-white">{value}</p>
      <p className="mt-2 text-sm text-white/46">{hint}</p>
    </div>
  )
}

export default function MyAccountClient({ user }: { user: IUser }) {
  const reduceMotion = useReducedMotion()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [savingProfile, setSavingProfile] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [profile, setProfile] = useState<ProfileData>({
    _id: String(user._id ?? ''),
    name: user.name ?? '',
    email: user.email ?? '',
    mobile: user.mobile ?? '',
    role: user.role ?? 'user',
  })
  const [form, setForm] = useState({
    name: user.name ?? '',
    mobile: user.mobile ?? '',
  })
  const [wallet, setWallet] = useState<WalletHistory>({ balance: 0, transactions: [], total: 0 })
  const [proStatus, setProStatus] = useState<ProStatus>({ isPro: false, pro: null })
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)

  const loadAccountData = async (silent = false) => {
    if (silent) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }

    try {
      const [profileRes, walletRes, proRes, notificationsRes] = await Promise.all([
        fetch('/api/user/profile', { credentials: 'include', cache: 'no-store' }),
        fetch('/api/wallet/history?limit=5', { credentials: 'include', cache: 'no-store' }),
        fetch('/api/user/pro/subscribe', { credentials: 'include', cache: 'no-store' }),
        fetch('/api/notifications?limit=5', { credentials: 'include', cache: 'no-store' }),
      ])

      const [profileJson, walletJson, proJson, notificationsJson] = await Promise.all([
        profileRes.json().catch(() => null),
        walletRes.json().catch(() => null),
        proRes.json().catch(() => null),
        notificationsRes.json().catch(() => null),
      ])

      if (profileRes.ok && profileJson) {
        const nextProfile = profileJson as ProfileData
        setProfile(nextProfile)
        setForm({
          name: safeText(nextProfile.name) || user.name || '',
          mobile: safeText(nextProfile.mobile) || user.mobile || '',
        })
      }

      if (walletRes.ok && walletJson) {
        setWallet({
          balance: Number(walletJson.balance ?? 0),
          transactions: Array.isArray(walletJson.transactions) ? walletJson.transactions : [],
          total: Number(walletJson.total ?? 0),
        })
      }

      if (proRes.ok && proJson) {
        setProStatus(proJson as ProStatus)
      }

      if (notificationsRes.ok && notificationsJson) {
        setNotifications(Array.isArray(notificationsJson.items) ? notificationsJson.items : [])
        setUnreadCount(Number(notificationsJson.unreadCount ?? 0))
      }
    } catch (error) {
      console.error(error)
      toast.error('Unable to refresh account details right now.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void loadAccountData()
  }, [])

  const saveProfile = async () => {
    try {
      setSavingProfile(true)

      const response = await fetch('/api/user/profile', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          mobile: form.mobile.trim(),
        }),
      })

      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(typeof payload?.message === 'string' ? payload.message : 'Failed to update profile.')
      }

      toast.success('Profile updated.')
      await loadAccountData(true)
      router.refresh()
    } catch (error) {
      console.error(error)
      toast.error(error instanceof Error ? error.message : 'Failed to update profile.')
    } finally {
      setSavingProfile(false)
    }
  }

  const displayRole = useMemo(() => {
    if (profile.role === 'deliveryboy') return 'Delivery Partner'
    if (profile.role === 'moderator') return 'Platform Moderator'
    if (profile.role === 'admin') return 'Store Admin'
    if (profile.role === 'superadmin') return 'Super Admin'
    return 'Shopper'
  }, [profile.role])

  if (loading) {
    return (
      <div className="freshiby-luxe-page">
        <Nav user={user} />
        <main className="mx-auto flex min-h-[70vh] w-[92%] max-w-7xl items-center justify-center pt-24 sm:pt-28">
          <div className="freshiby-luxe-panel inline-flex items-center gap-3 px-6 py-5 text-white/72">
            <Loader2 className="h-5 w-5 animate-spin text-orange-200" />
            Loading your account studio...
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="freshiby-luxe-page">
      <Nav user={user} />

      <main className="mx-auto w-[92%] max-w-7xl pb-24 pt-24 sm:pt-28">
        <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="text-[0.78rem] font-semibold uppercase tracking-[0.3em] text-emerald-300/88">
              Account studio
            </p>
            <h1 className="mt-3 text-4xl font-bold tracking-[-0.05em] text-white sm:text-[3.35rem]">
              Rewards, profile, and subscription control.
            </h1>
            <p className="mt-3 text-sm leading-8 text-white/56 sm:text-[1.03rem]">
              This is your personal Freshiby hub now. Track wallet rewards, manage Pro membership, update profile
              details, follow orders, and keep FreshPulse close without the old seller-intake clutter.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href="/user/my-order" className="freshiby-luxe-chip text-sm font-semibold text-white/80">
              <Package className="h-4 w-4 text-emerald-200/80" />
              My orders
            </Link>
            <Link href="/demand" className="freshiby-luxe-chip text-sm font-semibold text-white/80">
              <Sparkles className="h-4 w-4 text-orange-200/80" />
              FreshPulse
            </Link>
            <Link href="/pro" className="freshiby-luxe-chip text-sm font-semibold text-white/80">
              <Crown className="h-4 w-4 text-amber-200/85" />
              Pro membership
            </Link>
            <button onClick={() => void loadAccountData(true)} className="freshiby-luxe-chip text-sm font-semibold text-white/70">
              {refreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4 text-emerald-300" />}
              Refresh
            </button>
          </div>
        </header>

        <section className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Wallet balance"
            value={money(wallet.balance)}
            hint={`${wallet.total} reward transaction${wallet.total === 1 ? '' : 's'} recorded`}
          />
          <StatCard
            label="Unread alerts"
            value={String(unreadCount)}
            hint={unreadCount ? 'Fresh platform activity waiting' : 'You are fully caught up'}
          />
          <StatCard
            label="Membership"
            value={proStatus.isPro ? 'Pro active' : 'Standard'}
            hint={proStatus.isPro && proStatus.pro ? `Runs until ${formatDate(proStatus.pro.endDate)}` : 'Upgrade for 2x rewards'}
          />
          <StatCard
            label="Member since"
            value={formatDate(profile.createdAt)}
            hint={displayRole}
          />
        </section>

        <div className="mt-8 grid gap-6 xl:grid-cols-[0.92fr_1.08fr]">
          <section className="freshiby-luxe-panel-strong p-6 sm:p-7">
            <div className="relative z-[1]">
              <div className="flex items-start gap-4">
                <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-3xl border border-white/10 bg-white/[0.06]">
                  {user.image ? (
                    <Image src={user.image} alt={user.name} fill className="object-cover" sizes="64px" />
                  ) : (
                    <UserCircle2 className="h-10 w-10 text-white/52" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-emerald-200/76">
                    Account profile
                  </p>
                  <h2 className="mt-2 truncate text-2xl font-bold tracking-[-0.04em] text-white">{profile.name || user.name}</h2>
                  <p className="mt-1 truncate text-sm text-white/50">{profile.email}</p>
                  <p className="mt-2 text-xs uppercase tracking-[0.24em] text-orange-200/76">{displayRole}</p>
                </div>
              </div>

              <div className="mt-6 grid gap-4">
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Full name</label>
                  <input
                    value={form.name}
                    onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                    className="freshiby-luxe-input text-sm"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Mobile</label>
                  <input
                    value={form.mobile}
                    onChange={(event) => setForm((current) => ({ ...current, mobile: event.target.value }))}
                    className="freshiby-luxe-input text-sm"
                    inputMode="tel"
                  />
                </div>

                <div className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4 text-sm text-white/56">
                  Use this panel for profile cleanup and contact updates. Subscription perks, rewards, and FreshPulse
                  access now live elsewhere in the page instead of the old seller submission form.
                </div>
              </div>

              <motion.button
                type="button"
                whileHover={reduceMotion ? undefined : { y: -1 }}
                whileTap={reduceMotion ? undefined : { scale: 0.985 }}
                onClick={() => void saveProfile()}
                disabled={savingProfile}
                className={[
                  'mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[20px] px-4 text-sm font-semibold text-white transition',
                  savingProfile
                    ? 'cursor-not-allowed bg-white/[0.08] text-white/45'
                    : 'bg-gradient-to-r from-orange-500 to-orange-400 shadow-[0_22px_48px_-26px_rgba(255,132,0,0.6)] hover:-translate-y-0.5',
                ].join(' ')}
              >
                {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save profile
              </motion.button>
            </div>
          </section>

          <section className="grid gap-6">
            <div className="freshiby-luxe-panel p-6">
              <div className="relative z-[1]">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-orange-200/76">
                      Pro membership
                    </p>
                    <h2 className="mt-2 text-2xl font-bold tracking-[-0.04em] text-white">
                      {proStatus.isPro ? 'Freshiby Pro is active' : 'Unlock Freshiby Pro'}
                    </h2>
                    <p className="mt-3 max-w-2xl text-sm leading-7 text-white/56">
                      {proStatus.isPro && proStatus.pro
                        ? `Your membership is active until ${formatDate(proStatus.pro.endDate)} with a ${proStatus.pro.creditMultiplier}x credit multiplier.`
                        : 'Upgrade for 2x rewards, early FreshPulse signal access, and premium retention perks at Rs99/month.'}
                    </p>
                  </div>

                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-300/18 bg-amber-400/10 text-amber-100 shadow-[0_18px_36px_-24px_rgba(255,179,0,0.45)]">
                    <Crown className="h-5 w-5" />
                  </div>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <StatCard label="Wallet multiplier" value={proStatus.isPro && proStatus.pro ? `${proStatus.pro.creditMultiplier}x` : '1x'} hint="Applied to future reward events" />
                  <StatCard label="Membership tier" value={proStatus.isPro ? 'Pro' : 'Standard'} hint={proStatus.isPro ? 'Premium perks unlocked' : 'Upgrade available now'} />
                </div>

                <Link
                  href="/pro"
                  className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-[20px] border border-white/10 bg-white/[0.04] px-4 py-3.5 text-sm font-semibold text-white/84 transition hover:border-white/16 hover:bg-white/[0.06]"
                >
                  {proStatus.isPro ? 'Manage membership' : 'Open Pro checkout'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="freshiby-luxe-panel p-6">
              <div className="relative z-[1]">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-emerald-200/76">
                      Rewards wallet
                    </p>
                    <h2 className="mt-2 text-2xl font-bold tracking-[-0.04em] text-white">{money(wallet.balance)}</h2>
                    <p className="mt-3 max-w-2xl text-sm leading-7 text-white/56">
                      Wallet rewards from demand fulfillment, Pro bonuses, and platform credits collect here. Recent
                      movements are shown below.
                    </p>
                  </div>

                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-300/18 bg-emerald-400/10 text-emerald-100 shadow-[0_18px_36px_-24px_rgba(16,185,129,0.45)]">
                    <Wallet className="h-5 w-5" />
                  </div>
                </div>

                <div className="mt-5 space-y-3">
                  {wallet.transactions.length ? (
                    wallet.transactions.map((transaction) => (
                      <div
                        key={transaction._id ?? `${transaction.reason}-${transaction.createdAt}`}
                        className="flex items-start justify-between gap-3 rounded-[18px] border border-white/10 bg-white/[0.04] px-4 py-4"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">{transaction.reason || 'Wallet activity'}</p>
                          <p className="mt-1 text-xs text-white/42">{formatRelativeDate(transaction.createdAt)}</p>
                        </div>
                        <div className="text-right">
                          <p className={`text-sm font-bold ${transaction.type === 'credit' ? 'text-emerald-200' : 'text-orange-200'}`}>
                            {transaction.type === 'credit' ? '+' : '-'}
                            {money(Number(transaction.amount ?? 0))}
                          </p>
                          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-white/34">{transaction.type}</p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-[22px] border border-white/10 bg-white/[0.04] px-5 py-12 text-center text-sm text-white/48">
                      Reward activity will appear here once the platform credits your wallet.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>

        <section className="mt-6 grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
          <div className="freshiby-luxe-panel p-6">
            <div className="relative z-[1]">
              <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-orange-200/76">
                Quick paths
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-[-0.04em] text-white">Keep the high-intent flows close.</h2>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <Link href="/user/my-order" className="rounded-[20px] border border-white/10 bg-white/[0.04] p-4 text-white/82 transition hover:border-white/16 hover:bg-white/[0.06]">
                  <Package className="h-5 w-5 text-emerald-200" />
                  <p className="mt-4 text-sm font-semibold">Orders</p>
                  <p className="mt-2 text-xs leading-6 text-white/48">Track live deliveries, statuses, and history.</p>
                </Link>
                <Link href="/demand" className="rounded-[20px] border border-white/10 bg-white/[0.04] p-4 text-white/82 transition hover:border-white/16 hover:bg-white/[0.06]">
                  <Sparkles className="h-5 w-5 text-orange-200" />
                  <p className="mt-4 text-sm font-semibold">FreshPulse</p>
                  <p className="mt-2 text-xs leading-6 text-white/48">Request products, vote demand up, and place lock-ins.</p>
                </Link>
                <Link href="/pro" className="rounded-[20px] border border-white/10 bg-white/[0.04] p-4 text-white/82 transition hover:border-white/16 hover:bg-white/[0.06]">
                  <Crown className="h-5 w-5 text-amber-200" />
                  <p className="mt-4 text-sm font-semibold">Pro perks</p>
                  <p className="mt-2 text-xs leading-6 text-white/48">Unlock 2x rewards and early access signals.</p>
                </Link>
              </div>
            </div>
          </div>

          <div className="freshiby-luxe-panel p-6">
            <div className="relative z-[1]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-emerald-200/76">
                    Notification center
                  </p>
                  <h2 className="mt-2 text-2xl font-bold tracking-[-0.04em] text-white">Recent alerts</h2>
                </div>
                <div className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-white/58">
                  {unreadCount} unread
                </div>
              </div>

              <div className="mt-5 space-y-3">
                {notifications.length ? (
                  notifications.map((notification) => {
                    const content = (
                      <div className="flex items-start justify-between gap-3 rounded-[20px] border border-white/10 bg-white/[0.04] px-4 py-4 transition hover:border-white/16 hover:bg-white/[0.06]">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">{safeText(notification.title) || 'Freshiby alert'}</p>
                          <p className="mt-2 text-sm leading-6 text-white/52">
                            {safeText(notification.message) || 'Open to review the latest platform update.'}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-xs uppercase tracking-[0.18em] text-white/30">
                            {notification.readAt ? 'Seen' : 'New'}
                          </p>
                          <p className="mt-2 text-xs text-white/38">{formatRelativeDate(notification.createdAt)}</p>
                        </div>
                      </div>
                    )

                    return notification.href ? (
                      <Link key={notification._id} href={notification.href}>
                        {content}
                      </Link>
                    ) : (
                      <div key={notification._id}>{content}</div>
                    )
                  })
                ) : (
                  <div className="rounded-[22px] border border-white/10 bg-white/[0.04] px-5 py-12 text-center text-sm text-white/48">
                    No notifications yet. Freshiby will surface rewards, demand, and subscription updates here.
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}

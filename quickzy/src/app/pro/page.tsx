'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, CreditCard, Crown, Gift, Loader2, Shield, Sparkles, Zap } from 'lucide-react'
import toast from 'react-hot-toast'
import { useSession } from 'next-auth/react'
import Nav from '@/components/Nav'

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

type ProStatus = {
  isPro: boolean
  pro?: { startDate: string; endDate: string; creditMultiplier: number } | null
}

const benefits = [
  { icon: Sparkles, label: '2x Credit Multiplier', desc: 'Earn double credits on every demand fulfillment' },
  { icon: Shield, label: 'No Credit Expiry', desc: 'Your earned credits never expire' },
  { icon: Zap, label: 'Priority Demand Signals', desc: 'Get notified first when your demands are fulfilled' },
  { icon: Crown, label: 'Pro Badge', desc: 'Exclusive profile badge showing your Pro status' },
  { icon: Gift, label: '50 Welcome Credits', desc: 'Instant bonus credits when you subscribe' },
] as const

const TIERS = {
  monthly: {
    label: 'Monthly Plan',
    price: 99,
    period: 'month',
    perDay: 'That is less than ₹3.3/day for premium features',
    savings: null as string | null,
    perks: [] as string[],
  },
  quarterly: {
    label: 'Quarterly Plan',
    price: 249,
    period: '3 months',
    perDay: 'Only ₹2.8/day — save ₹48 vs monthly',
    savings: 'Save ₹48 vs monthly',
    perks: ['Exclusive drops access', 'Dedicated support channel'],
  },
  annual: {
    label: 'Annual Plan',
    price: 499,
    period: 'year',
    perDay: 'Just ₹1.4/day — save ₹689 vs monthly',
    savings: 'Save ₹689/year',
    perks: ['Free delivery on first 5 orders/month', 'Exclusive drops access', 'Priority support'],
  },
} as const

type TierKey = keyof typeof TIERS

export default function ProPage() {
  const [status, setStatus] = useState<ProStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [subscribing, setSubscribing] = useState(false)
  const [selectedTier, setSelectedTier] = useState<TierKey>('monthly')

  const { data: session } = useSession()
  const navUser = session?.user ? { 
    ...session.user, 
    _id: session.user.id,
    role: session.user.role as any
  } : null

  useEffect(() => {
    fetch('/api/user/pro/subscribe', { credentials: 'include' })
      .then((response) => response.json())
      .then(setStatus)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const handleSubscribe = async () => {
    setSubscribing(true)
    try {
      const response = await fetch('/api/user/pro/subscribe', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier: selectedTier }),
      })
      const data = await response.json()
      if (data.url) {
        window.location.href = data.url
        return
      }
      if (data.pro) {
        toast.success('You are already a Pro member!')
        setStatus({ isPro: true, pro: data.pro })
        return
      }
      throw new Error(data.message || 'Failed to start checkout')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to subscribe')
    } finally {
      setSubscribing(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-amber-500" />
      </div>
    )
  }

  return (
    <>
      <Nav user={navUser} />
      <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(245,158,11,0.14),transparent_28%),linear-gradient(180deg,#faf5eb_0%,#fcf8f0_48%,#f8f3e8_100%)] px-4 pb-16 pt-28 dark:bg-[radial-gradient(circle_at_top,rgba(245,158,11,0.18),transparent_20%),linear-gradient(180deg,#120e07_0%,#15110a_52%,#110d07_100%)] sm:px-6">
        <div className="mx-auto max-w-3xl space-y-8">
        <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-400 to-orange-500 shadow-[0_18px_50px_-20px_rgba(245,158,11,0.6)]">
            <Crown className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] text-[#2e1a04] dark:text-white sm:text-5xl">
            Freshiby Pro
          </h1>
          <p className="mt-3 text-base text-[#6b5a3a] dark:text-white/60">
            Unlock demand-driven shopping, richer rewards, and early FreshPulse access.
          </p>
        </motion.header>

        {status?.isPro && status.pro ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`${cardClass} border-amber-300/50 bg-gradient-to-br from-amber-50/80 to-orange-50/60 text-center dark:border-amber-400/20 dark:from-amber-500/10 dark:to-orange-500/5`}
          >
            <Crown className="mx-auto h-10 w-10 text-amber-500" />
            <h2 className="mt-3 text-xl font-extrabold text-[#2e1a04] dark:text-white">You are a Pro member</h2>
            <p className="mt-2 text-sm text-[#6b5a3a] dark:text-white/50">
              Active until{' '}
              <span className="font-bold text-amber-700 dark:text-amber-300">
                {new Date(status.pro.endDate).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
            </p>
            <p className="mt-1 text-xs text-[#6b5a3a] dark:text-white/40">
              Credit multiplier: {status.pro.creditMultiplier}x
            </p>
          </motion.div>
        ) : null}

        <div className="space-y-3">
          {benefits.map((benefit, index) => (
            <motion.div
              key={benefit.label}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.06 }}
              className={`${cardClass} flex items-center gap-4`}
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 shadow-sm">
                <benefit.icon className="h-5 w-5 text-white" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#2e1a04] dark:text-white">{benefit.label}</p>
                <p className="mt-0.5 text-xs text-[#6b5a3a] dark:text-white/50">{benefit.desc}</p>
              </div>
              <Check className="ml-auto h-5 w-5 shrink-0 text-amber-500" />
            </motion.div>
          ))}
        </div>

        {!status?.isPro ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35 }}
            className="space-y-4"
          >
            {/* Tier Toggle */}
            <div className="flex justify-center">
              <div className="inline-flex rounded-2xl border border-amber-200/50 bg-amber-50/60 p-1 dark:border-amber-400/15 dark:bg-amber-500/10">
                {([
                  { key: 'monthly' as const, label: 'Monthly' },
                  { key: 'quarterly' as const, label: 'Quarterly' },
                  { key: 'annual' as const, label: 'Annual' },
                ]).map(({ key, label }) => (
                  <button
                    key={key}
                    onClick={() => setSelectedTier(key)}
                    className={`rounded-xl px-5 py-2.5 text-sm font-semibold transition ${
                      selectedTier === key
                        ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-[0_12px_28px_-14px_rgba(245,158,11,0.5)]'
                        : 'text-[#6b5a3a] hover:text-[#2e1a04] dark:text-white/50 dark:hover:text-white/70'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Pricing Card */}
            <motion.div
              key={selectedTier}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25 }}
              className={`${cardClass} border-amber-200/60 bg-gradient-to-br from-amber-50/80 to-orange-50/60 text-center dark:border-amber-400/15 dark:from-amber-500/10 dark:to-orange-500/5`}
            >
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-700 dark:text-amber-300">
                {TIERS[selectedTier].label}
              </p>
              <div className="mt-3 flex items-baseline justify-center gap-1">
                <span className="text-5xl font-extrabold tracking-[-0.04em] text-[#2e1a04] dark:text-white">
                  {'\u20B9'}{TIERS[selectedTier].price}
                </span>
                <span className="text-sm text-[#6b5a3a] dark:text-white/50">
                  /{TIERS[selectedTier].period}
                </span>
              </div>

              {TIERS[selectedTier].savings && (
                <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <Sparkles className="h-3 w-3" />
                  {TIERS[selectedTier].savings}
                </p>
              )}

              <p className="mt-2 text-xs text-[#6b5a3a] dark:text-white/40">
                {TIERS[selectedTier].perDay}
              </p>

              {/* Tier-specific perks */}
              {TIERS[selectedTier].perks.length > 0 && (
                <div className="mt-4 space-y-1.5">
                  {TIERS[selectedTier].perks.map((perk) => (
                    <div key={perk} className="flex items-center justify-center gap-2 text-xs text-amber-700 dark:text-amber-300">
                      <Check className="h-3 w-3" />
                      <span>{perk}</span>
                    </div>
                  ))}
                </div>
              )}

              <button
                onClick={handleSubscribe}
                disabled={subscribing}
                className="mt-6 inline-flex w-full max-w-xs items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 py-4 text-sm font-bold text-white shadow-[0_18px_40px_-20px_rgba(245,158,11,0.55)] transition hover:-translate-y-0.5 disabled:opacity-60"
              >
                {subscribing ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    <CreditCard className="h-5 w-5" />
                    Subscribe — {'\u20B9'}{TIERS[selectedTier].price}/{TIERS[selectedTier].period}
                  </>
                )}
              </button>

              <p className="mt-3 text-[10px] text-[#6b5a3a] dark:text-white/35">
                Secure payment via Stripe · Cancel anytime
              </p>
            </motion.div>
          </motion.div>
        ) : null}
      </div>
    </div>
    </>
  )
}

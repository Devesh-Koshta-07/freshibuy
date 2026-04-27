'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Crown, Loader2, Sparkles } from 'lucide-react'

export default function ProSuccessPage() {
  const [verifying, setVerifying] = useState(true)

  useEffect(() => {
    // Give the webhook a moment to process, then verify
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/user/pro/subscribe', { credentials: 'include' })
        const data = await res.json()
        if (data.isPro) {
          setVerifying(false)
        } else {
          // Webhook might still be processing, wait a bit more
          setTimeout(() => setVerifying(false), 3000)
        }
      } catch {
        setVerifying(false)
      }
    }, 2000)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,rgba(245,158,11,0.14),transparent_28%),linear-gradient(180deg,#faf5eb_0%,#fcf8f0_48%,#f8f3e8_100%)] px-4 dark:bg-[radial-gradient(circle_at_top,rgba(245,158,11,0.18),transparent_20%),linear-gradient(180deg,#120e07_0%,#15110a_52%,#110d07_100%)]">
      <div className="mx-auto max-w-md rounded-[2rem] border border-amber-200/50 bg-white/70 p-10 text-center shadow-2xl backdrop-blur-2xl dark:border-amber-400/15 dark:bg-white/5">
        <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-400 to-orange-500 text-4xl shadow-lg">
          {verifying ? (
            <Loader2 className="h-10 w-10 animate-spin text-white" />
          ) : (
            <Crown className="h-10 w-10 text-white" />
          )}
        </div>
        <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-[#2e1a04] dark:text-white">
          {verifying ? 'Activating Pro...' : 'Welcome to Pro!'}
        </h1>
        <p className="mt-3 text-sm text-[#6b5a3a] dark:text-white/60">
          {verifying
            ? 'We are verifying your payment and activating your Pro membership...'
            : 'Your Pro membership is now active. Enjoy 2x credits, no expiry, and priority demand signals.'}
        </p>

        {!verifying && (
          <div className="mt-6 space-y-3">
            <div className="flex flex-wrap justify-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                <Sparkles className="h-3 w-3" />
                2x Credits
              </span>
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                No Expiry
              </span>
              <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-800 dark:bg-violet-500/15 dark:text-violet-300">
                +50 Bonus Credits
              </span>
            </div>

            <Link
              href="/pro"
              className="mt-4 inline-block rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-8 py-3 text-sm font-bold text-white shadow-lg transition hover:-translate-y-0.5"
            >
              Explore Pro Features
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}

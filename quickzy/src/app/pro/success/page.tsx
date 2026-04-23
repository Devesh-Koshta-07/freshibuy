'use client'

export default function ProSuccessPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,rgba(245,158,11,0.14),transparent_28%),linear-gradient(180deg,#faf5eb_0%,#fcf8f0_48%,#f8f3e8_100%)] px-4 dark:bg-[radial-gradient(circle_at_top,rgba(245,158,11,0.18),transparent_20%),linear-gradient(180deg,#120e07_0%,#15110a_52%,#110d07_100%)]">
      <div className="mx-auto max-w-md rounded-[2rem] border border-amber-200/50 bg-white/70 p-10 text-center shadow-2xl backdrop-blur-2xl dark:border-amber-400/15 dark:bg-white/5">
        <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-400 to-orange-500 text-4xl shadow-lg">
          🎉
        </div>
        <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-[#2e1a04] dark:text-white">
          Welcome to Pro!
        </h1>
        <p className="mt-3 text-sm text-[#6b5a3a] dark:text-white/60">
          Your Pro membership is now active. Enjoy 2x credits, no expiry, and priority demand signals.
        </p>
        <a
          href="/"
          className="mt-6 inline-block rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-8 py-3 text-sm font-bold text-white shadow-lg transition hover:-translate-y-0.5"
        >
          Start Shopping
        </a>
      </div>
    </div>
  )
}

'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, ArrowRight, RefreshCcw, XCircle } from 'lucide-react'

import Nav from '@/components/Nav'
import type { IUser } from '@/redux/userSlice'

const QZ_EASE: readonly [number, number, number, number] = [0.22, 1, 0.36, 1]

export default function OrderFailedClient({ user, groupId }: { user: IUser; groupId: string | null }) {
  const reduceMotion = useReducedMotion()
  const [cancelling, setCancelling] = useState(false)

  useEffect(() => {
    if (!groupId) return

    let mounted = true
    const cancelOrder = async () => {
      setCancelling(true)
      try {
        await fetch('/api/user/cancel-unpaid-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ groupId }),
        })
      } catch (e) {
        console.error('Cancellation failed:', e)
      } finally {
        if (mounted) setCancelling(false)
      }
    }

    void cancelOrder()
    return () => {
      mounted = false
    }
  }, [groupId])

  return (
    <>
      <Nav user={user} />
      <main className="min-h-screen bg-[#02130b] pt-24 selection:bg-emerald-500/30 selection:text-emerald-100">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl">
            <motion.div
              initial={reduceMotion ? undefined : { opacity: 0, scale: 0.98, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.4, ease: QZ_EASE }}
              className="relative overflow-hidden rounded-[2.5rem] border border-red-500/20 bg-[radial-gradient(circle_at_20%_0%,rgba(239,68,68,0.1),transparent_55%),radial-gradient(circle_at_85%_35%,rgba(248,113,113,0.05),transparent_60%),#0b1612] p-8 text-center shadow-[0_50px_140px_-40px_rgba(239,68,68,0.15)] sm:p-14"
            >
              <div className="relative mx-auto">
                <motion.div
                  initial={reduceMotion ? undefined : { scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: reduceMotion ? 0 : 0.5, ease: QZ_EASE, delay: 0.1 }}
                  className="mx-auto grid h-24 w-24 place-items-center rounded-3xl border border-red-500/30 bg-red-500/10 shadow-[0_0_80px_-20px_rgba(239,68,68,0.4)]"
                >
                  <XCircle className="h-10 w-10 text-red-500" />
                </motion.div>

                <motion.div
                  initial={reduceMotion ? undefined : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2, duration: 0.4 }}
                >
                  <h1 className="mt-8 text-2xl font-extrabold tracking-[-0.04em] text-white sm:text-3xl">
                    Payment Unsuccessful
                  </h1>
                  <p className="mx-auto mt-3 max-w-sm text-sm leading-7 text-white/70 sm:text-base">
                    Your checkout session was cancelled or failed. Unpaid orders have been safely cancelled.
                  </p>
                </motion.div>

                {cancelling && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="mt-6 flex items-center justify-center gap-2 text-sm font-semibold text-white/50"
                  >
                    <RefreshCcw className="h-4 w-4 animate-spin text-red-400" />
                    Cancelling items...
                  </motion.div>
                )}

                <motion.div
                  initial={reduceMotion ? undefined : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3, duration: 0.4 }}
                  className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row"
                >
                  <motion.div
                    whileHover={reduceMotion ? undefined : { y: -3, scale: 1.01 }}
                    whileTap={reduceMotion ? undefined : { scale: 0.99 }}
                    className="w-full sm:w-auto"
                  >
                    <Link
                      href="/user/cart/checkout"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-red-500/30 bg-red-500/10 px-6 py-3.5 text-sm font-semibold text-red-100 shadow-[0_22px_40px_-20px_rgba(239,68,68,0.2)] transition hover:-translate-y-0.5 hover:bg-red-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/50"
                    >
                      <RefreshCcw className="h-4 w-4" />
                      Try Payment Again
                    </Link>
                  </motion.div>

                  <Link
                    href="/user/cart"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/12 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white/85 transition hover:-translate-y-0.5 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 sm:w-auto"
                  >
                    Return to Cart
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </motion.div>
              </div>
            </motion.div>
          </div>
        </div>
      </main>
    </>
  )
}

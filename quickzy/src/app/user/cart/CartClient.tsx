'use client'

import React, { useMemo } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, CheckCircle2, Minus, Plus, Trash2, Truck } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'

import Nav from '@/components/Nav'
import RecommendationCarousel from '@/components/RecommendationCarousel'
import { decreaseQuantity, getCartLineCount, increaseQuantity, removeFromCart } from '@/redux/cartSlice'
import type { AppDispatch, RootState } from '@/redux/store'
import type { IUser } from '@/redux/userSlice'

const FREE_DELIVERY_THRESHOLD = 600
const DELIVERY_FEE = 40
const parsePrice = (value: string) => {
  const normalized = value.replace(/[^\d.-]/g, '').trim()
  const numeric = Number(normalized)
  return Number.isFinite(numeric) ? numeric : 0
}

const formatINR = (amount: number) =>
  new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amount)

const money = (amount: number) => `${'\u20B9'}${formatINR(amount)}`

function AnimatedValue({ value, className }: { value: string; className?: string }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={value}
        initial={{ y: 8, opacity: 0, filter: 'blur(8px)' }}
        animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
        exit={{ y: -8, opacity: 0, filter: 'blur(8px)' }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className={className}
      >
        {value}
      </motion.span>
    </AnimatePresence>
  )
}

function BasketIllustration({ floating }: { floating: boolean }) {
  return (
    <motion.div
      animate={floating ? { y: [0, -10, 0] } : undefined}
      transition={floating ? { duration: 6.5, repeat: Infinity, ease: 'easeInOut' } : undefined}
    >
      <svg viewBox="0 0 240 200" className="h-44 w-44">
        <defs>
          <linearGradient id="qz-basket" x1="40" y1="60" x2="200" y2="190" gradientUnits="userSpaceOnUse">
            <stop stopColor="#ffffff" stopOpacity="0.85" />
            <stop offset="1" stopColor="#eaf6ef" stopOpacity="0.95" />
          </linearGradient>
          <linearGradient id="qz-handle" x1="80" y1="20" x2="160" y2="70" gradientUnits="userSpaceOnUse">
            <stop stopColor="#27ae60" stopOpacity="0.55" />
            <stop offset="1" stopColor="#a3e635" stopOpacity="0.5" />
          </linearGradient>
          <filter id="qz-softShadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="18" stdDeviation="14" floodColor="#0f3d2e" floodOpacity="0.16" />
          </filter>
        </defs>

        <g filter="url(#qz-softShadow)">
          <path
            d="M74 78c0-24 19-43 46-43s46 19 46 43"
            fill="none"
            stroke="url(#qz-handle)"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <path
            d="M54 78h132c10 0 18 9 16 19l-14 77c-2 10-11 17-21 17H73c-10 0-19-7-21-17l-14-77c-2-10 6-19 16-19Z"
            fill="url(#qz-basket)"
            stroke="rgba(255,255,255,0.7)"
            strokeWidth="2"
          />
          <path
            d="M71 78l14 113M104 78l8 113M136 78l-8 113M169 78l-14 113"
            stroke="rgba(39,174,96,0.18)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path d="M70 128h100" stroke="rgba(15,61,46,0.10)" strokeWidth="10" strokeLinecap="round" />
        </g>

        <g>
          <circle cx="82" cy="74" r="18" fill="rgba(239,68,68,0.85)" />
          <circle cx="110" cy="58" r="16" fill="rgba(163,230,53,0.9)" />
          <circle cx="144" cy="68" r="18" fill="rgba(245,158,11,0.85)" />
          <path d="M108 44c8 2 12 7 12 14-8-2-12-7-12-14Z" fill="rgba(39,174,96,0.75)" />
          <path d="M154 54c7 2 11 7 11 13-8-2-11-7-11-13Z" fill="rgba(39,174,96,0.62)" />
        </g>
      </svg>
    </motion.div>
  )
}

export default function CartClient({ user }: { user: IUser }) {
  const reduceMotion = useReducedMotion()
  const router = useRouter()
  const dispatch = useDispatch<AppDispatch>()
  const { cartData } = useSelector((state: RootState) => state.cart)

  const itemCount = getCartLineCount(cartData)
  const derived = useMemo(() => {
    const storeSubtotals = new Map<string, number>()
    let subtotal = 0
    let discountedSubtotal = 0

    for (const item of cartData) {
      const unitOriginal = parsePrice(item.originalPrice ?? item.price)
      const unitPrice = parsePrice(item.price)

      subtotal += unitOriginal * item.quantity
      discountedSubtotal += unitPrice * item.quantity

      const key = item.storeId ?? 'legacy'
      storeSubtotals.set(key, (storeSubtotals.get(key) ?? 0) + unitPrice * item.quantity)
    }

    const discount = Math.max(0, subtotal - discountedSubtotal)

    let deliveryFee = 0
    for (const storeSubtotal of storeSubtotals.values()) {
      if (storeSubtotal > 0 && storeSubtotal < FREE_DELIVERY_THRESHOLD) {
        deliveryFee += DELIVERY_FEE
      }
    }

    const total = Math.max(0, discountedSubtotal + deliveryFee)
    const storeCount = storeSubtotals.size

    const onlyStoreSubtotal = storeCount === 1 ? (Array.from(storeSubtotals.values())[0] ?? 0) : 0
    const remainingForFreeDelivery = Math.max(0, FREE_DELIVERY_THRESHOLD - onlyStoreSubtotal)
    const deliveryProgress = Math.min(100, (onlyStoreSubtotal / FREE_DELIVERY_THRESHOLD) * 100)

    return { subtotal, discount, deliveryFee, total, storeCount, remainingForFreeDelivery, deliveryProgress }
  }, [cartData])

  const isMultiStore = derived.storeCount > 1
  const subtotal = derived.subtotal
  const discount = derived.discount
  const deliveryFee = derived.deliveryFee
  const total = derived.total
  const remainingForFreeDelivery = derived.remainingForFreeDelivery
  const deliveryProgress = derived.deliveryProgress

  const listVariants = {
    hidden: {},
    show: { transition: { staggerChildren: 0.075, delayChildren: 0.05 } },
  }

  const rowVariants = {
    hidden: { opacity: 0, y: 18, scale: 0.985, filter: 'blur(10px)' },
    show: {
      opacity: 1,
      y: 0,
      scale: 1,
      filter: 'blur(0px)',
      transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as const },
    },
    exit: {
      opacity: 0,
      y: 14,
      scale: 0.98,
      filter: 'blur(10px)',
      transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const },
    },
  }

  const glassCard =
    'relative overflow-hidden rounded-[2.25rem] border border-white/70 bg-white/60 shadow-[0_36px_90px_-56px_rgba(7,26,19,0.5)] backdrop-blur-xl dark:border-white/10 dark:bg-white/5'

  return (
    <div className="freshiby-luxe-page relative">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 top-[-120px] h-[520px] w-[520px] rounded-full bg-gradient-to-br from-[#A3E635]/35 via-[#27ae60]/20 to-transparent blur-3xl" />
        <div className="absolute -right-48 top-10 h-[560px] w-[560px] rounded-full bg-gradient-to-br from-orange-400/20 via-amber-300/10 to-transparent blur-3xl" />
        <div className="absolute bottom-[-220px] left-[20%] h-[560px] w-[560px] rounded-full bg-gradient-to-br from-emerald-300/20 via-lime-200/10 to-transparent blur-3xl" />

        <motion.div
          className="absolute right-[-70px] top-[110px] hidden opacity-[0.12] blur-[0.4px] sm:block"
          animate={reduceMotion ? undefined : { y: [0, -16, 0], rotate: [-4, 2, -4] }}
          transition={reduceMotion ? undefined : { duration: 9.5, repeat: Infinity, ease: 'easeInOut' }}
        >
          <Image src="/vegetables/tomato.png" width={260} height={260} alt="" className="select-none" />
        </motion.div>
        <motion.div
          className="absolute left-[-70px] bottom-[80px] hidden opacity-[0.1] blur-[0.6px] lg:block"
          animate={reduceMotion ? undefined : { y: [0, 18, 0], rotate: [3, -2, 3] }}
          transition={reduceMotion ? undefined : { duration: 11.5, repeat: Infinity, ease: 'easeInOut' }}
        >
          <Image src="/vegetables/carrot.png" width={300} height={300} alt="" className="select-none" />
        </motion.div>
        <motion.div
          className="absolute right-[14%] bottom-[-120px] hidden opacity-[0.09] blur-[0.7px] xl:block"
          animate={reduceMotion ? undefined : { y: [0, -14, 0], rotate: [2, -2, 2] }}
          transition={reduceMotion ? undefined : { duration: 12.5, repeat: Infinity, ease: 'easeInOut' }}
        >
          <Image src="/vegetables/broccoli.png" width={260} height={260} alt="" className="select-none" />
        </motion.div>
      </div>

      <Nav user={user} cartBadgeCount={itemCount} />

      <main className="mx-auto w-[92%] max-w-7xl pb-24 pt-24 sm:pt-28">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-3xl"
        >
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-full border border-white/60 bg-white/55 px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800 shadow-sm backdrop-blur transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/70 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f9f7] dark:border-white/10 dark:bg-white/5 dark:text-white/80 dark:hover:bg-white/10 dark:focus-visible:ring-offset-[#0b1110]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to dashboard
          </Link>

          <h1 className="mt-7 text-4xl font-extrabold tracking-[-0.04em] text-[#0F3D2E] sm:text-5xl dark:text-white">
            Shopping Cart
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#496154] sm:text-base dark:text-white/60">
            Review your groceries before checkout
          </p>

          <div className={`${glassCard} mt-7 px-6 py-6 sm:px-8`}>
            <div
              className="pointer-events-none absolute inset-0 opacity-80"
              style={{
                background:
                  'radial-gradient(circle at 15% 0%, rgba(163,230,53,0.20), transparent 60%), radial-gradient(circle at 85% 10%, rgba(39,174,96,0.16), transparent 64%)',
              }}
            />

            <div className="relative flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {isMultiStore || remainingForFreeDelivery > 0 ? (
                    <Truck className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
                  )}

                  <p className="text-sm font-semibold text-[#0F3D2E] dark:text-white">
                    {isMultiStore
                      ? `Multi-store cart: checkout will create ${derived.storeCount} store orders.`
                      : remainingForFreeDelivery > 0
                        ? `You are ${money(remainingForFreeDelivery)} away from FREE delivery`
                        : 'You unlocked FREE delivery!'}
                  </p>
                </div>
                <span className="rounded-full border border-white/55 bg-white/55 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#335044] backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-white/70">
                  {isMultiStore ? 'Per-store free at ' : 'Free at '}
                  {money(FREE_DELIVERY_THRESHOLD)}
                </span>
              </div>

              {isMultiStore ? (
                <p className="text-xs text-[#6b8176] dark:text-white/45">
                  Delivery fee is calculated per store subtotal after discounts.
                </p>
              ) : (
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/5 ring-1 ring-black/5 dark:bg-white/10 dark:ring-white/10">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-[#A3E635] via-[#2ecc71] to-[#27ae60]"
                    initial={false}
                    animate={{ width: `${deliveryProgress}%` }}
                    transition={{ duration: reduceMotion ? 0 : 0.9, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
              )}
            </div>
          </div>
        </motion.div>

        {cartData.length === 0 ? (
          <section className="mt-10">
            <div className={`${glassCard} px-6 py-14 text-center sm:px-10`}>
              <div
                className="pointer-events-none absolute inset-0 opacity-70"
                style={{
                  background:
                    'radial-gradient(circle at 30% 0%, rgba(163,230,53,0.18), transparent 56%), radial-gradient(circle at 90% 10%, rgba(39,174,96,0.14), transparent 60%)',
                }}
              />
              <div className="relative mx-auto flex max-w-md flex-col items-center">
                <BasketIllustration floating={!reduceMotion} />
                <h2 className="mt-6 text-2xl font-bold tracking-[-0.03em] text-[#0F3D2E] dark:text-white">
                  Your cart is empty
                </h2>
                <p className="mt-2 text-sm leading-7 text-[#4b6357] dark:text-white/60">
                  Start adding fresh groceries!
                </p>
                <Link
                  href="/dashboard"
                  className="mt-7 inline-flex items-center justify-center rounded-full bg-gradient-to-r from-[#2ecc71] to-[#27ae60] px-6 py-3 text-sm font-semibold text-white shadow-[0_18px_30px_-18px_rgba(22,163,74,0.55)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_26px_44px_-20px_rgba(22,163,74,0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f9f7] dark:focus-visible:ring-offset-[#0b1110]"
                >
                  Browse Groceries
                </Link>
              </div>
            </div>
          </section>
        ) : (
          <section className="mt-10 grid gap-7 xl:grid-cols-[minmax(0,1fr)_390px]">
            <div className={glassCard}>
              <div className="border-b border-black/5 px-6 py-5 dark:border-white/10">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="min-w-0">
                    <p className="whitespace-nowrap text-xs font-semibold uppercase tracking-[0.26em] text-emerald-700/75 dark:text-emerald-300/75">
                      Cart items
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[#0F3D2E] dark:text-white">
                      {itemCount} {itemCount === 1 ? 'item' : 'items'} in your basket
                    </p>
                  </div>
                </div>

                <div className="mt-4 hidden gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#63796e] lg:grid lg:grid-cols-[minmax(200px,1fr)_minmax(90px,140px)_minmax(150px,170px)_minmax(90px,140px)_72px] xl:gap-4 dark:text-white/45">
                  <span>Product</span>
                  <span className="text-right">Price</span>
                  <span className="text-center">Quantity</span>
                  <span className="text-right">Total</span>
                  <span className="text-right">Remove</span>
                </div>
              </div>

              <motion.div variants={listVariants} initial="hidden" animate="show" className="flex flex-col gap-4 p-4 sm:p-6">
                <AnimatePresence mode="popLayout">
                  {cartData.map((item) => {
                    const unitPrice = parsePrice(item.price)
                    const lineTotal = unitPrice * item.quantity
                    const stock =
                      typeof item.stock === 'number' && Number.isFinite(item.stock) ? item.stock : null
                    const canIncrease = stock === null || item.quantity < stock

                    return (
                      <motion.div
                        key={item._id}
                        layout
                        variants={rowVariants}
                        exit="exit"
                        className="group relative overflow-hidden rounded-[1.6rem] border border-white/70 bg-white/70 px-3 py-3 shadow-[0_20px_55px_-46px_rgba(10,34,24,0.24)] backdrop-blur-xl transition-all duration-500 hover:-translate-y-0.5 hover:shadow-[0_30px_78px_-56px_rgba(10,34,24,0.34)] sm:px-4 sm:py-4 dark:border-white/10 dark:bg-white/5"
                      >
                        <div
                          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                          style={{
                            background:
                              'radial-gradient(circle at 20% 0%, rgba(163,230,53,0.14), transparent 60%), radial-gradient(circle at 90% 40%, rgba(39,174,96,0.12), transparent 56%)',
                          }}
                        />

                        <div className="relative flex flex-col gap-3 sm:gap-4 lg:grid lg:gap-3 lg:grid-cols-[minmax(200px,1fr)_minmax(90px,140px)_minmax(150px,170px)_minmax(90px,140px)_72px] lg:items-center xl:gap-4">
                          <div className="flex items-center gap-4">
                            <div className="relative h-[68px] w-[68px] flex-none overflow-hidden rounded-2xl border border-black/5 bg-white shadow-sm sm:h-[74px] sm:w-[74px] dark:border-white/10 dark:bg-white/5">
                              <Image
                                src={item.image}
                                alt={item.name}
                                fill
                                sizes="(max-width: 640px) 68px, 74px"
                                className="object-contain p-2.5 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                              />
                            </div>

                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold tracking-[-0.02em] text-[#0F3D2E] dark:text-white">
                                {item.name}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-200 dark:ring-emerald-400/25">
                                  {item.category}
                                </span>
                                <span className="text-xs font-medium tabular-nums text-[#63796e] dark:text-white/55">
                                  {item.quantity}
                                  {' \u00d7 '}
                                  {item.unit}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:contents">
                            <div className="flex flex-col gap-1 lg:items-end">
                              <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#7a9085] lg:hidden dark:text-white/45">
                                Price
                              </span>
                              <p className="text-sm font-semibold text-[#1a3a2d] dark:text-white/80">
                                <AnimatedValue value={money(unitPrice)} className="tabular-nums" />
                              </p>
                            </div>

                            <div className="flex flex-col gap-1 lg:items-center">
                              <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#7a9085] lg:hidden dark:text-white/45">
                                Qty
                              </span>
                              <div className="inline-flex items-center justify-between rounded-full border border-black/5 bg-white/70 px-1 py-0.5 shadow-sm backdrop-blur sm:px-1.5 sm:py-1 dark:border-white/10 dark:bg-white/5">
                                <motion.button
                                  type="button"
                                  whileTap={reduceMotion ? undefined : { scale: 0.92 }}
                                  aria-label="Decrease quantity"
                                  onClick={() => dispatch(decreaseQuantity(item._id))}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#0F3D2E] shadow-[0_12px_18px_-14px_rgba(10,34,24,0.35)] ring-1 ring-black/5 transition-colors hover:bg-[#eef3ef] sm:h-9 sm:w-9 dark:bg-[#0b1110] dark:text-white dark:ring-white/10 dark:hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <Minus className="h-4 w-4" />
                                </motion.button>

                                <AnimatedValue
                                  value={String(item.quantity)}
                                  className="min-w-10 text-center text-sm font-semibold tabular-nums text-[#0F3D2E] dark:text-white"
                                />

                                <motion.button
                                  type="button"
                                  whileTap={reduceMotion ? undefined : { scale: 0.92 }}
                                  aria-label="Increase quantity"
                                  disabled={!canIncrease}
                                  onClick={() => dispatch(increaseQuantity(item._id))}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#0F3D2E] shadow-[0_12px_18px_-14px_rgba(10,34,24,0.35)] ring-1 ring-black/5 transition-colors hover:bg-[#eef3ef] sm:h-9 sm:w-9 dark:bg-[#0b1110] dark:text-white dark:ring-white/10 dark:hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <Plus className="h-4 w-4" />
                                </motion.button>
                              </div>
                            </div>

                            <div className="flex flex-col gap-1 lg:items-end">
                              <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#7a9085] lg:hidden dark:text-white/45">
                                Total
                              </span>
                              <p className="text-sm font-extrabold text-[#0F3D2E] dark:text-white">
                                <AnimatedValue value={money(lineTotal)} className="tabular-nums" />
                              </p>
                            </div>
                          </div>

                          <div className="mt-1 flex justify-end lg:mt-0 lg:justify-end">
                            <motion.button
                              type="button"
                              whileHover={reduceMotion ? undefined : { scale: 1.04 }}
                              whileTap={reduceMotion ? undefined : { scale: 0.94 }}
                              aria-label={`Remove ${item.name} from cart`}
                              onClick={() => dispatch(removeFromCart(item._id))}
                              className="inline-flex h-9 w-9 flex-none items-center justify-center rounded-full border border-black/5 bg-white/65 text-[#335044] shadow-sm backdrop-blur transition-colors hover:bg-rose-50 hover:text-rose-700 sm:h-10 sm:w-10 dark:border-white/10 dark:bg-white/5 dark:text-white/70 dark:hover:bg-rose-500/10 dark:hover:text-rose-200"
                            >
                              <Trash2 className="h-4 w-4" />
                            </motion.button>
                          </div>
                        </div>
                      </motion.div>
                    )
                  })}
                </AnimatePresence>
              </motion.div>
            </div>

            <aside className="xl:sticky xl:top-24">
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1], delay: 0.08 }}
                className={`${glassCard} p-6 sm:p-7`}
              >
                <div
                  className="pointer-events-none absolute inset-0 opacity-80"
                  style={{
                    background:
                      'radial-gradient(circle at 30% 0%, rgba(163,230,53,0.16), transparent 58%), radial-gradient(circle at 90% 10%, rgba(39,174,96,0.12), transparent 60%)',
                  }}
                />

                <div className="relative">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold tracking-[-0.03em] text-[#0F3D2E] dark:text-white">
                        Order Summary
                      </h2>
                      <p className="mt-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">
                        Secure checkout
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/60 bg-white/55 px-3 py-1 text-xs font-semibold text-emerald-700 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-emerald-200">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      Live totals
                    </span>
                  </div>

                  <div className="mt-6 space-y-3 text-sm">
                    <div className="flex items-center justify-between gap-3 text-[#335044] dark:text-white/70">
                      <span>Subtotal</span>
                      <span className="font-semibold tabular-nums text-[#0F3D2E] dark:text-white">
                        <AnimatedValue value={money(subtotal)} />
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-[#335044] dark:text-white/70">
                      <span>Delivery Fee{isMultiStore ? ` (${derived.storeCount} stores)` : ''}</span>
                      <span className="font-semibold tabular-nums text-[#0F3D2E] dark:text-white">
                        <AnimatedValue value={money(deliveryFee)} />
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-[#335044] dark:text-white/70">
                      <span>Discount</span>
                      <span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-200">
                        -<AnimatedValue value={money(discount)} />
                      </span>
                    </div>
                  </div>

                  <div className="mt-6 rounded-2xl border border-black/5 bg-white/55 px-4 py-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-[#0F3D2E] dark:text-white">Total</span>
                      <span className="text-lg font-extrabold tabular-nums text-[#0F3D2E] dark:text-white">
                        <AnimatedValue value={money(total)} />
                      </span>
                    </div>
                    {isMultiStore ? (
                      <p className="mt-2 text-xs text-[#6b8176] dark:text-white/45">
                        Delivery fee is calculated per store. Checkout will create {derived.storeCount} store orders.
                      </p>
                    ) : remainingForFreeDelivery > 0 ? (
                      <p className="mt-2 text-xs text-[#6b8176] dark:text-white/45">
                        Add {money(remainingForFreeDelivery)} more to unlock free delivery.
                      </p>
                    ) : (
                      <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-200">
                        FREE delivery unlocked. Nice pick.
                      </p>
                    )}
                  </div>

                  <div className="mt-7 flex flex-col gap-3">
                    <Link
                      href="/dashboard"
                      className="inline-flex w-full items-center justify-center rounded-full border border-emerald-200 bg-transparent px-5 py-3 text-sm font-semibold text-emerald-800 transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-white/40 hover:shadow-sm dark:border-white/15 dark:text-white/80 dark:hover:bg-white/10"
                    >
                      Continue Shopping
                    </Link>
                    <motion.button
                      type="button"
                      onClick={() => router.push('/user/cart/checkout')}
                      whileHover={reduceMotion ? undefined : { scale: 1.02 }}
                      whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#2ecc71] to-[#27ae60] px-5 py-3.5 text-sm font-semibold text-white shadow-[0_18px_34px_-20px_rgba(22,163,74,0.58)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_28px_52px_-24px_rgba(22,163,74,0.62)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f6f9f7] dark:focus-visible:ring-offset-[#0b1110]"
                    >
                      Checkout Now
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/20">
                        <span className="text-white/95">{'\u2192'}</span>
                      </span>
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            </aside>
          </section>
        )}
        {/* Shopping Recommendations */}
        <div className="mt-20">
          <RecommendationCarousel
            title="Complete Your Basket"
            context="cart"
            icon="ðŸ›ï¸"
            limit={12}
          />
        </div>
      </main>
    </div>
  )
}




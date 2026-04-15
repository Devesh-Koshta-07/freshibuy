'use client'

import { memo, useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { Flame, Minus, Plus, ShoppingCart, Star } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import { useSession } from 'next-auth/react'
import toast from 'react-hot-toast'

import { getBlurDataURL, getOptimizedImageUrl } from '@/lib/image'
import WishlistButton from '@/components/WishlistButton'
import { addToCart, decreaseQuantity, increaseQuantity } from '@/redux/cartSlice'
import { AppDispatch, RootState } from '@/redux/store'

type GroceryItem = {
  _id: string
  name: string
  category: string
  price: string
  unit: string
  image: string
  storeId?: string
  storeName?: string
  storeLogo?: string
  isIndependentSeller?: boolean
  stock?: number
  discountPercent?: number
  rating?: number
  reviewCount?: number
  createdAt?: string
  updatedAt?: string
}

const formatIndianPrice = (value: string) => {
  const normalized = value.replace(/[^\d.-]/g, '').trim()
  const numeric = Number(normalized)

  if (!Number.isFinite(numeric)) return value

  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(numeric)
}

const parseNumeric = (value: string) => {
  const normalized = value.replace(/[^\d.-]/g, '').trim()
  const numeric = Number(normalized)
  return Number.isFinite(numeric) ? numeric : Number.NaN
}

function StarRating({ rating, reviewCount }: { rating: number; reviewCount: number }) {
  const fullStars = Math.floor(rating)
  const hasHalfStar = rating - fullStars >= 0.3
  const emptyStars = 5 - fullStars - (hasHalfStar ? 1 : 0)

  return (
    <div className="flex items-center gap-1.5">
      <div className="flex items-center">
        {Array.from({ length: fullStars }).map((_, index) => (
          <Star key={`full-${index}`} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
        ))}
        {hasHalfStar ? (
          <div className="relative">
            <Star className="h-3.5 w-3.5 text-gray-300 dark:text-gray-600" />
            <div className="absolute inset-0 overflow-hidden" style={{ width: '50%' }}>
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            </div>
          </div>
        ) : null}
        {Array.from({ length: emptyStars }).map((_, index) => (
          <Star key={`empty-${index}`} className="h-3.5 w-3.5 text-gray-300 dark:text-gray-600" />
        ))}
      </div>
      <span className="text-[0.7rem] font-medium text-[#6a7d73] dark:text-[#8aa195]">
        ({reviewCount > 999 ? `${(reviewCount / 1000).toFixed(1)}k` : reviewCount})
      </span>
    </div>
  )
}

const GroceryItemCard = memo(function GroceryItemCard({
  item,
  initialWishlisted = false,
  onWishlistToggle,
  onProductClick,
}: {
  item: GroceryItem
  initialWishlisted?: boolean
  onWishlistToggle?: (productId: string, wishlisted: boolean) => void
  onProductClick?: () => void
}) {
  const dispatch = useDispatch<AppDispatch>()
  const router = useRouter()
  const { status } = useSession()
  const cartItem = useSelector((state: RootState) =>
    state.cart.cartData.find((cartEntry) => cartEntry._id === item._id),
  )
  const isFreshCategory = item.category.trim().toLowerCase() === 'fruits & vegetables'
  const [showQuantityControls, setShowQuantityControls] = useState(false)
  const autoCollapseTimeoutRef = useRef<number | null>(null)

  const clearAutoCollapseTimeout = useCallback(() => {
    if (autoCollapseTimeoutRef.current == null) return
    window.clearTimeout(autoCollapseTimeoutRef.current)
    autoCollapseTimeoutRef.current = null
  }, [])

  const scheduleAutoCollapse = useCallback(() => {
    clearAutoCollapseTimeout()
    autoCollapseTimeoutRef.current = window.setTimeout(() => {
      autoCollapseTimeoutRef.current = null
      setShowQuantityControls(false)
    }, 5000)
  }, [clearAutoCollapseTimeout])

  useEffect(() => clearAutoCollapseTimeout, [clearAutoCollapseTimeout])

  useEffect(() => {
    if (!(cartItem && cartItem.quantity > 0)) return

    const timer = window.setTimeout(() => {
      setShowQuantityControls(true)
      scheduleAutoCollapse()
    }, 0)

    return () => window.clearTimeout(timer)
  }, [cartItem, scheduleAutoCollapse])

  const showControls = Boolean(cartItem) && showQuantityControls
  const stock = typeof item.stock === 'number' && Number.isFinite(item.stock) ? item.stock : 0
  const inStock = stock > 0

  const basePrice = parseNumeric(item.price)
  const discountPercent =
    typeof item.discountPercent === 'number' && Number.isFinite(item.discountPercent) ? item.discountPercent : 0
  const discountActive = discountPercent > 0 && Number.isFinite(basePrice) && basePrice > 0
  const discountedPrice = discountActive ? Math.round(basePrice * (1 - discountPercent / 100)) : basePrice
  const displayPrice = discountActive ? String(discountedPrice) : item.price

  const rating = typeof item.rating === 'number' && Number.isFinite(item.rating) ? item.rating : 0
  const reviewCount = typeof item.reviewCount === 'number' && Number.isFinite(item.reviewCount) ? item.reviewCount : 0
  const isLowStock = inStock && stock <= 10
  const saveAmount = discountActive ? Math.max(0, Math.round(basePrice - discountedPrice)) : 0

  const handleAddToCart = () => {
    if (!inStock) return

    // ── Login gate: redirect guests to sign in ──
    if (status !== 'authenticated') {
      toast.error('Sign in to add items to your cart', {
        style: {
          borderRadius: '12px',
          background: '#1a1a2e',
          color: '#fff',
          border: '1px solid rgba(255,255,255,0.1)',
        },
        iconTheme: { primary: '#f59e0b', secondary: '#fff' },
      })
      router.push('/signin')
      return
    }

    setShowQuantityControls(true)

    if (cartItem) {
      if (stock && cartItem.quantity >= stock) return
      dispatch(increaseQuantity(item._id))
    } else {
      dispatch(
        addToCart({
          ...item,
          price: displayPrice,
          originalPrice: item.price,
          discountPercent,
          quantity: 1,
        }),
      )
    }

    scheduleAutoCollapse()
  }

  const handleDecrease = () => {
    dispatch(decreaseQuantity(item._id))
    scheduleAutoCollapse()
  }

  const handleIncrease = () => {
    if (stock && (cartItem?.quantity ?? 0) >= stock) return
    dispatch(increaseQuantity(item._id))
    scheduleAutoCollapse()
  }

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-[1.6rem] border border-[#dce5dd] bg-[linear-gradient(180deg,rgba(255,255,255,0.98)_0%,rgba(250,252,249,0.98)_100%)] shadow-[0_18px_38px_-30px_rgba(13,34,23,0.18)] transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-1 hover:border-[#cad7cd] hover:shadow-[0_24px_52px_-30px_rgba(13,34,23,0.24)] dark:border-[#24342d] dark:bg-[linear-gradient(180deg,rgba(14,20,18,0.98)_0%,rgba(10,15,13,0.98)_100%)] dark:hover:border-[#31443a] dark:hover:shadow-[0_28px_60px_-34px_rgba(0,0,0,0.68)]">
      {isFreshCategory ? (
        <span className="pointer-events-none absolute left-4 top-4 z-20 rounded-full border border-emerald-200 bg-white/[0.92] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-700 shadow-[0_14px_28px_-18px_rgba(15,118,110,0.32)] dark:border-emerald-400/15 dark:bg-[#0d1512]/90 dark:text-emerald-200">
          Fresh
        </span>
      ) : null}

      {discountActive ? (
        <span className="pointer-events-none absolute right-4 top-4 z-20 inline-flex items-center gap-1 rounded-full border border-amber-200 bg-[#fff7ed]/95 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#c2410c] shadow-[0_14px_28px_-18px_rgba(251,146,60,0.32)] dark:border-amber-300/15 dark:bg-[#2a1809]/90 dark:text-amber-200">
          <Flame className="h-3 w-3" />
          {Math.round(discountPercent)}% off
        </span>
      ) : null}

      <Link href={`/product/${item._id}`} className="block" onClick={onProductClick}>
        <div className="relative aspect-square overflow-hidden border-b border-[#e8efe8] bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,1)_0%,rgba(245,244,236,0.96)_46%,rgba(237,243,238,0.98)_100%)] dark:border-white/8 dark:bg-[radial-gradient(circle_at_top_left,rgba(26,35,31,0.98)_0%,rgba(15,22,19,0.98)_52%,rgba(10,15,13,1)_100%)]">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_14%,rgba(255,255,255,0.96),transparent_36%),radial-gradient(circle_at_82%_12%,rgba(153,230,180,0.14),transparent_28%)] dark:bg-[radial-gradient(circle_at_18%_14%,rgba(255,255,255,0.06),transparent_32%),radial-gradient(circle_at_82%_12%,rgba(52,211,153,0.12),transparent_28%)]" />

          <Image
            src={getOptimizedImageUrl(item.image, 560)}
            fill
            alt={item.name}
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-contain p-5 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
            placeholder="blur"
            blurDataURL={getBlurDataURL('#eef3ef')}
          />

          {isLowStock ? (
            <div className="absolute bottom-4 left-4 z-20">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200/80 bg-white/[0.92] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-red-600 shadow-[0_12px_24px_-16px_rgba(220,38,38,0.26)] dark:border-red-400/15 dark:bg-[rgba(42,17,20,0.88)] dark:text-red-200">
                <span className="qz-urgency-dot h-1.5 w-1.5 rounded-full bg-current" />
                Only {stock} left
              </span>
            </div>
          ) : null}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex max-w-full truncate rounded-full border border-[#dbe7dc] bg-[#f4f8f5] px-3 py-1 text-[0.7rem] font-semibold text-[#2f6b47] dark:border-white/10 dark:bg-white/[0.04] dark:text-[#a8d6b7]">
            {item.category}
          </span>
          <span
            className={`inline-flex rounded-full px-2.5 py-1 text-[0.68rem] font-semibold ${
              inStock
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300'
                : 'bg-slate-100 text-slate-600 dark:bg-white/[0.05] dark:text-slate-300'
            }`}
          >
            {inStock ? 'In stock' : 'Out of stock'}
          </span>
        </div>

        <Link href={`/product/${item._id}`} className="block" onClick={onProductClick}>
          <h3 className="mt-3 min-h-[3rem] text-[1.02rem] font-semibold leading-6 tracking-[-0.03em] text-[#12241b] transition-colors duration-200 group-hover:text-[#0f6a3a] dark:text-[#f3f8f4] dark:group-hover:text-emerald-300">
            {item.name}
          </h3>
        </Link>

        {rating > 0 ? <div className="mt-2"><StarRating rating={rating} reviewCount={reviewCount} /></div> : null}

        {item.storeName || item.isIndependentSeller ? (
          <p className="mt-2 truncate text-xs font-medium text-[#687c71] dark:text-[#8ca395]">
            {item.isIndependentSeller ? 'Independent seller' : `Sold by ${item.storeName}`}
            {item.isIndependentSeller && item.storeName ? <span>{' | '}{item.storeName}</span> : null}
          </p>
        ) : (
          <div className="mt-2 h-4" />
        )}

        <div className="mt-auto pt-4">
          <div className="rounded-[1.25rem] border border-[#e4ece5] bg-white/[0.88] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] dark:border-white/8 dark:bg-white/[0.03]">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="flex items-end gap-1.5">
                  <span className="tabular-nums text-[1.4rem] font-semibold tracking-[-0.04em] text-[#10251b] dark:text-[#f3f8f4]">
                    {'\u20B9'}
                    {formatIndianPrice(displayPrice)}
                  </span>
                  <span className="pb-0.5 text-[0.8rem] font-medium text-[#708275] dark:text-[#8aa195]">
                    /{item.unit}
                  </span>
                </div>

                {discountActive ? (
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.72rem]">
                    <span className="font-medium text-[#7b8d83] line-through dark:text-[#70867a]">
                      {'\u20B9'}
                      {formatIndianPrice(item.price)}
                    </span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                      Save {'\u20B9'}
                      {formatIndianPrice(String(saveAmount))}
                    </span>
                  </div>
                ) : (
                  <p className="mt-1 text-[0.72rem] font-medium text-[#728478] dark:text-[#889f92]">
                    {isLowStock ? `Only ${stock} left` : 'Ready for quick add'}
                  </p>
                )}
              </div>

              {reviewCount > 0 ? (
                <div className="rounded-full bg-[#f3f7f2] px-3 py-1.5 text-[0.7rem] font-semibold text-[#607468] dark:bg-white/[0.04] dark:text-[#95ab9e]">
                  {reviewCount > 999 ? `${(reviewCount / 1000).toFixed(1)}k` : reviewCount} reviews
                </div>
              ) : null}
            </div>
          </div>

          <div className="mt-3 flex items-stretch gap-3">
            <div className="min-w-0 flex-1">
              <AnimatePresence mode="wait">
                {!showControls ? (
                  <motion.button
                    key="add-btn"
                    type="button"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    whileTap={{ scale: 0.98 }}
                    disabled={!inStock}
                    className={`inline-flex w-full items-center justify-center gap-2 rounded-[1rem] px-4 py-3 text-sm font-semibold transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22c55e] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0d1412] ${
                      inStock
                        ? 'bg-[#163a28] text-white shadow-[0_20px_34px_-22px_rgba(22,58,40,0.48)] hover:bg-[#1b4a32] hover:shadow-[0_24px_42px_-24px_rgba(22,58,40,0.56)]'
                        : 'cursor-not-allowed bg-slate-300 text-slate-600 shadow-none dark:bg-slate-700 dark:text-slate-300'
                    }`}
                    onClick={handleAddToCart}
                  >
                    <ShoppingCart className="h-4 w-4" />
                    {inStock ? 'Add to cart' : 'Out of stock'}
                  </motion.button>
                ) : (
                  <motion.div
                    key="qty-stepper"
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.94 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="flex items-center justify-between rounded-[1rem] border border-[#dfe8e0] bg-[#f5f9f6] px-2 py-1.5 shadow-[0_16px_30px_-26px_rgba(15,118,110,0.42)] dark:border-emerald-400/15 dark:bg-emerald-950/20"
                  >
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-[0.9rem] bg-white text-[#10251b] shadow-[0_12px_24px_-18px_rgba(10,34,24,0.35)] ring-1 ring-black/5 transition-colors hover:bg-[#eef3ef] dark:bg-[#0d1412] dark:text-[#eef7f1] dark:ring-white/10 dark:hover:bg-white/10"
                      aria-label="Decrease quantity"
                      onClick={handleDecrease}
                    >
                      <Minus className="h-4 w-4" />
                    </motion.button>

                    <span className="min-w-[2.75rem] text-center text-sm font-semibold tabular-nums text-[#10251b] dark:text-[#eef7f1]">
                      {cartItem?.quantity ?? 0}
                    </span>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-[0.9rem] bg-[#163a28] text-white shadow-[0_14px_22px_-14px_rgba(22,58,40,0.52)] transition-colors hover:bg-[#1b4a32]"
                      aria-label="Increase quantity"
                      onClick={handleIncrease}
                    >
                      <Plus className="h-4 w-4" />
                    </motion.button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <WishlistButton
              productId={item._id}
              isWishlisted={initialWishlisted}
              onToggle={onWishlistToggle}
              size={18}
              className="h-[3.25rem] w-[3.25rem] shrink-0 rounded-[1rem] border border-[#dfe8e0] bg-white/[0.88] shadow-[0_16px_30px_-26px_rgba(10,34,24,0.28)] hover:bg-white dark:border-white/10 dark:bg-white/[0.05] dark:hover:bg-white/[0.09]"
            />
          </div>
        </div>
      </div>

      <style jsx>{`
        .qz-urgency-dot {
          animation: qzUrgencyPulse 1.4s ease-in-out infinite;
        }

        @keyframes qzUrgencyPulse {
          0%,
          100% {
            opacity: 1;
            transform: scale(1);
          }
          50% {
            opacity: 0.45;
            transform: scale(0.7);
          }
        }
      `}</style>
    </article>
  )
})

GroceryItemCard.displayName = 'GroceryItemCard'

export default GroceryItemCard

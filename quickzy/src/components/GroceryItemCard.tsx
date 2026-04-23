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
    <article className="group relative flex h-full flex-col overflow-hidden rounded-[1rem] border border-white/80 bg-white shadow-[0_10px_26px_rgba(0,0,0,0.14)] transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-[#F5720A]/20 hover:shadow-[0_18px_38px_rgba(0,0,0,0.2)] dark:border-white/10 dark:bg-[linear-gradient(180deg,rgba(255,255,255,0.98)_0%,rgba(247,243,234,0.98)_100%)] dark:hover:border-[#F5720A]/20">
      {isFreshCategory ? (
        <span className="pointer-events-none absolute left-4 top-4 z-20 rounded-full bg-[#166534] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#4ADE80] shadow-[0_14px_28px_-18px_rgba(22,101,52,0.34)]">
          Fresh
        </span>
      ) : null}

      {discountActive ? (
        <span className="pointer-events-none absolute right-4 top-4 z-20 inline-flex items-center gap-1 rounded-full bg-[#F5720A] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-white shadow-[0_14px_28px_-18px_rgba(245,114,10,0.32)]">
          <Flame className="h-3 w-3" />
          {Math.round(discountPercent)}% off
        </span>
      ) : null}

      <Link href={`/product/${item._id}`} className="block" onClick={onProductClick}>
        <div className="relative aspect-square overflow-hidden border-b border-[#eef2ea] bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,1)_0%,rgba(248,246,239,0.98)_52%,rgba(242,247,242,0.98)_100%)]">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_14%,rgba(255,255,255,0.96),transparent_36%),radial-gradient(circle_at_82%_12%,rgba(34,197,94,0.08),transparent_28%)]" />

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
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F43F5E]/16 bg-white px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F43F5E] shadow-[0_12px_24px_-16px_rgba(244,63,94,0.26)]">
                <span className="qz-urgency-dot h-1.5 w-1.5 rounded-full bg-current" />
                Only {stock} left
              </span>
            </div>
          ) : null}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex max-w-full truncate rounded-full border border-[#E7EEE7] bg-[#F7FAF7] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B7D6B]">
            {item.category}
          </span>
          <span
            className={`inline-flex rounded-full px-2.5 py-1 text-[0.68rem] font-semibold ${
              inStock
                ? 'bg-[#EDF9F1] text-[#16A34A]'
                : 'bg-[#F3F4F6] text-[#6B7D6B]'
            }`}
          >
            {inStock ? 'In stock' : 'Out of stock'}
          </span>
        </div>

        <Link href={`/product/${item._id}`} className="block" onClick={onProductClick}>
          <h3 className="mt-3 min-h-[3rem] text-[15px] font-medium leading-6 tracking-[-0.02em] text-[#142114] transition-colors duration-200 group-hover:text-[#16A34A]">
            {item.name}
          </h3>
        </Link>

        {rating > 0 ? <div className="mt-2"><StarRating rating={rating} reviewCount={reviewCount} /></div> : null}

        {item.storeName || item.isIndependentSeller ? (
          <p className="mt-2 truncate text-xs font-medium text-[#6B7D6B]">
            {item.isIndependentSeller ? 'Independent seller' : `Sold by ${item.storeName}`}
            {item.isIndependentSeller && item.storeName ? <span>{' | '}{item.storeName}</span> : null}
          </p>
        ) : (
          <div className="mt-2 h-4" />
        )}

        <div className="mt-auto pt-4">
          <div className="rounded-[1.25rem] border border-[#EEF2EA] bg-[#FCFCF9] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.82)]">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="flex items-end gap-1.5">
                  <span className="tabular-nums text-[20px] font-semibold tracking-[-0.04em] text-[#16A34A]">
                    {'\u20B9'}
                    {formatIndianPrice(displayPrice)}
                  </span>
                  <span className="pb-0.5 text-[0.8rem] font-medium text-[#6B7D6B]">
                    /{item.unit}
                  </span>
                </div>

                {discountActive ? (
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.72rem]">
                    <span className="font-medium text-[#6B7D6B] line-through">
                      {'\u20B9'}
                      {formatIndianPrice(item.price)}
                    </span>
                    <span className="rounded-full bg-[#1E3A2A] px-2.5 py-1 font-semibold text-[#4ADE80]">
                      Save {'\u20B9'}
                      {formatIndianPrice(String(saveAmount))}
                    </span>
                  </div>
                ) : (
                  <p className="mt-1 text-[0.72rem] font-medium text-[#6B7D6B]">
                    {isLowStock ? `Only ${stock} left` : 'Ready for quick add'}
                  </p>
                )}
              </div>

              {reviewCount > 0 ? (
                <div className="rounded-full bg-[#F7FAF7] px-3 py-1.5 text-[0.7rem] font-semibold text-[#6B7D6B]">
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
                    className={`inline-flex w-full items-center justify-center gap-2 rounded-[12px] px-4 py-3 text-sm font-medium transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] focus-visible:ring-offset-2 ${
                      inStock
                        ? 'bg-[#22C55E] text-white shadow-[0_20px_34px_-22px_rgba(34,197,94,0.42)] hover:bg-[#16A34A] hover:shadow-[0_24px_42px_-24px_rgba(34,197,94,0.52)]'
                        : 'cursor-not-allowed bg-slate-300 text-slate-600 shadow-none'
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
                    className="flex items-center justify-between rounded-[12px] border border-[#DCF2E3] bg-[#F1FBF4] px-2 py-1.5 shadow-[0_16px_30px_-26px_rgba(34,197,94,0.28)]"
                  >
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-[0.9rem] bg-white text-[#142114] shadow-[0_12px_24px_-18px_rgba(0,0,0,0.2)] ring-1 ring-black/5 transition-colors hover:bg-[#F3F7F1]"
                      aria-label="Decrease quantity"
                      onClick={handleDecrease}
                    >
                      <Minus className="h-4 w-4" />
                    </motion.button>

                    <span className="min-w-[2.75rem] text-center text-sm font-semibold tabular-nums text-[#142114]">
                      {cartItem?.quantity ?? 0}
                    </span>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-[0.9rem] bg-[#22C55E] text-white shadow-[0_14px_22px_-14px_rgba(34,197,94,0.42)] transition-colors hover:bg-[#16A34A]"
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
              className="h-[3.25rem] w-[3.25rem] shrink-0 rounded-[1rem] border border-[#E7EEE7] bg-white shadow-[0_16px_30px_-26px_rgba(0,0,0,0.16)] hover:bg-[#FFF8F3]"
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

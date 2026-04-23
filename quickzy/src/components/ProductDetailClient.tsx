'use client'

import { useCallback, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import { motion } from 'framer-motion'
import { BadgeCheck, Flame, Minus, Package, Plus, Shield, ShoppingCart, Snowflake, Sparkles, Star, Store, Truck, User } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'

import { addToCart, decreaseQuantity, increaseQuantity } from '@/redux/cartSlice'
import type { ProductDetails } from '@/lib/catalog/product'
import { getBlurDataURL, getOptimizedImageUrl } from '@/lib/image'
import type { AppDispatch, RootState } from '@/redux/store'

import ProductReviewsSection from './ProductReviewsSection'
import WishlistButton from './WishlistButton'

const DynamicRecommendationCarousel = dynamic(() => import('./RecommendationCarousel'), {
  loading: () => (
    <div className="grid gap-4 md:grid-cols-2">
      {Array.from({ length: 2 }).map((_, index) => (
        <div
          key={`product-recommendation-placeholder-${index}`}
          className="h-[280px] animate-pulse rounded-[1.8rem] border border-[#dce6dc] bg-white/75 dark:border-[#1a2620] dark:bg-white/5"
        />
      ))}
    </div>
  ),
})

const formatIndianPrice = (value: string) => {
  const numeric = Number(value.replace(/[^\d.-]/g, '').trim())
  if (!Number.isFinite(numeric)) return value
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(numeric)
}

const parseNumeric = (value: string) => {
  const numeric = Number(value.replace(/[^\d.-]/g, '').trim())
  return Number.isFinite(numeric) ? numeric : NaN
}

const FEATURE_META: Record<
  string,
  {
    icon: typeof Truck
    label: string
    sub: string
    color: string
    bg: string
  }
> = {
  'Fast delivery': {
    icon: Truck,
    label: 'Fast Delivery',
    sub: 'Quick doorstep arrival',
    color: 'text-[#4ADE80]',
    bg: 'bg-[#1E3A2A]',
  },
  'Quality checked': {
    icon: Shield,
    label: 'Quality Checked',
    sub: 'Fresh and carefully inspected',
    color: 'text-[#60A5FA]',
    bg: 'bg-[#1C2B1C]',
  },
  'Store fulfilled': {
    icon: Package,
    label: 'Store Fulfilled',
    sub: 'Handled directly by the store',
    color: 'text-[#FBBF24]',
    bg: 'bg-[#2A3D2A]',
  },
  'Cold chain kept': {
    icon: Snowflake,
    label: 'Cold Chain Kept',
    sub: 'Temperature-sensitive handling',
    color: 'text-[#60A5FA]',
    bg: 'bg-[#1C2B1C]',
  },
  'Sealed pack': {
    icon: BadgeCheck,
    label: 'Sealed Pack',
    sub: 'Packed and tamper-aware',
    color: 'text-[#F5720A]',
    bg: 'bg-[#2A3D2A]',
  },
  'Popular pick': {
    icon: Sparkles,
    label: 'Popular Pick',
    sub: 'Frequently chosen by shoppers',
    color: 'text-[#FBBF24]',
    bg: 'bg-[#2A3D2A]',
  },
}

export default function ProductDetailClient({ product }: { product: ProductDetails }) {
  const dispatch = useDispatch<AppDispatch>()
  const [selectedImage, setSelectedImage] = useState(0)

  const cartItem = useSelector((state: RootState) =>
    state.cart.cartData.find((entry) => entry._id === product._id),
  )
  const inStock = product.stock > 0
  const basePrice = parseNumeric(product.price)
  const discountPercent = product.discountPercent || 0
  const discountActive = discountPercent > 0 && Number.isFinite(basePrice) && basePrice > 0
  const discountedPrice = discountActive ? Math.round(basePrice * (1 - discountPercent / 100)) : basePrice
  const displayPrice = discountActive ? String(discountedPrice) : product.price
  const selectedHighlights = useMemo(() => {
    const fromProduct = product.productHighlights
      .map((label) => FEATURE_META[label])
      .filter((value): value is (typeof FEATURE_META)[keyof typeof FEATURE_META] => Boolean(value))

    if (fromProduct.length) return fromProduct

    return [
      FEATURE_META['Fast delivery'],
      FEATURE_META['Quality checked'],
      product.fulfillmentMethod === 'seller_pickup' ? FEATURE_META['Popular pick'] : FEATURE_META['Store fulfilled'],
    ].filter(Boolean)
  }, [product.fulfillmentMethod, product.productHighlights])

  const images = useMemo(
    () =>
      (product.images.length > 0 ? product.images : ['/placeholder.png']).map((image) =>
        getOptimizedImageUrl(image, 1200),
      ),
    [product.images],
  )

  const handleAddToCart = useCallback(() => {
    if (!inStock) return

    if (cartItem) {
      if (product.stock && cartItem.quantity >= product.stock) return
      dispatch(increaseQuantity(product._id))
      return
    }

    dispatch(
      addToCart({
        _id: product._id,
        name: product.name,
        category: product.category,
        price: displayPrice,
        originalPrice: product.price,
        discountPercent,
        unit: product.unit,
        image: images[0] || '',
        storeId: product.storeId,
        storeName: product.storeInfo?.name,
        storeLogo: product.storeInfo?.logo,
        stock: product.stock,
        quantity: 1,
      }),
    )
  }, [cartItem, discountPercent, dispatch, displayPrice, images, inStock, product])

  const handleDecrease = useCallback(() => {
    dispatch(decreaseQuantity(product._id))
  }, [dispatch, product._id])

  const handleIncrease = useCallback(() => {
    if (product.stock && (cartItem?.quantity ?? 0) >= product.stock) return
    dispatch(increaseQuantity(product._id))
  }, [cartItem?.quantity, dispatch, product._id, product.stock])

  return (
    <div className="freshiby-luxe-page pt-24">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
          <div className="space-y-4">
            <motion.div
              key={selectedImage}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.24 }}
              className="relative aspect-square overflow-hidden rounded-3xl border border-white/12 bg-[linear-gradient(180deg,rgba(36,51,36,0.96)_0%,rgba(15,26,15,0.98)_100%)] shadow-[0_24px_48px_rgba(0,0,0,0.28)]"
            >
              {discountActive ? (
                <span className="absolute left-4 top-4 z-10 rounded-full bg-[#F5720A] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg">
                  {Math.round(discountPercent)}% OFF
                </span>
              ) : null}
              <Image
                src={images[selectedImage]}
                fill
                alt={product.name}
                className="object-contain p-8"
                sizes="(max-width: 1024px) 100vw, 50vw"
                priority
                placeholder="blur"
                blurDataURL={getBlurDataURL('#eef3ef')}
              />
            </motion.div>

            {images.length > 1 ? (
              <div className="flex gap-3 overflow-x-auto pb-2">
                {images.map((image, index) => (
                  <button
                    key={`${image}-${index}`}
                    onClick={() => setSelectedImage(index)}
                    className={`relative h-20 w-20 flex-shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                      index === selectedImage
                        ? 'border-[#22C55E] shadow-[0_0_0_2px_rgba(34,197,94,0.3)]'
                        : 'border-white/12 hover:border-[#22C55E]/50'
                    }`}
                  >
                    <Image
                      src={image}
                      fill
                      alt={`${product.name} view ${index + 1}`}
                      className="object-contain p-2"
                      sizes="80px"
                      placeholder="blur"
                      blurDataURL={getBlurDataURL('#eef3ef')}
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-6">
            <span className="inline-flex w-fit rounded-full bg-[radial-gradient(circle_at_20%_30%,rgba(255,255,255,0.12),transparent_60%),linear-gradient(90deg,#166534,#22C55E_55%,#16A34A)] px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-white shadow-[0_14px_24px_-18px_rgba(34,197,94,0.46)]">
              {product.category}
            </span>

            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {product.name}
            </h1>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#FBBF24]/16 bg-[#FBBF24]/10 px-3 py-1.5 text-sm font-semibold text-[#FBBF24]">
                <Star className="h-4 w-4 fill-current" />
                {product.reviewCount > 0 ? product.rating.toFixed(1) : 'New'}
              </div>
              <span className="text-sm text-[var(--freshiby-text-muted)]">
                {product.reviewCount > 0
                  ? `${product.reviewCount} review${product.reviewCount === 1 ? '' : 's'}`
                  : 'No reviews yet'}
              </span>
            </div>

            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-bold tabular-nums text-[#4ADE80]">
                {'\u20B9'}
                {formatIndianPrice(displayPrice)}
              </span>
              <span className="text-lg text-[var(--freshiby-text-muted)]">per {product.unit}</span>
            </div>

            {discountActive ? (
              <div className="flex items-center gap-3">
                <span className="text-lg text-[var(--freshiby-text-muted)] line-through">{'\u20B9'}{formatIndianPrice(product.price)}</span>
                <span className="rounded-full bg-[#1E3A2A] px-3 py-1 text-sm font-semibold text-[#4ADE80]">
                  Save {'\u20B9'}
                  {Math.max(0, Math.round(basePrice - discountedPrice))}
                </span>
              </div>
            ) : null}

            <div className="flex items-center gap-2">
              <div className={`h-2.5 w-2.5 rounded-full ${inStock ? 'bg-[#22C55E] animate-pulse' : 'bg-[#F43F5E]'}`} />
              <span className={`text-sm font-semibold ${inStock ? 'text-[#4ADE80]' : 'text-[#F43F5E]'}`}>
                {inStock ? `In Stock (${product.stock} available)` : 'Out of Stock'}
              </span>
            </div>

            <div className="space-y-3">
              <div className="flex items-stretch gap-3">
                <div className="min-w-0 flex-1">
                  {!cartItem ? (
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      disabled={!inStock}
                      onClick={handleAddToCart}
                      className={`inline-flex w-full items-center justify-center gap-3 rounded-2xl px-8 py-4 text-base font-bold text-white shadow-xl transition-all duration-300 ${
                        inStock
                          ? 'bg-[#22C55E] hover:-translate-y-0.5 hover:bg-[#16A34A] shadow-[0_20px_40px_-20px_rgba(34,197,94,0.44)]'
                          : 'cursor-not-allowed bg-slate-400'
                      }`}
                    >
                      <ShoppingCart className="h-5 w-5" />
                      {inStock ? 'Add to Cart' : 'Out of Stock'}
                    </motion.button>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex items-center justify-between rounded-2xl border border-[#2A3D2A] bg-[#1C2B1C] px-4 py-3 shadow-sm"
                    >
                      <motion.button
                        whileTap={{ scale: 0.9 }}
                        onClick={handleDecrease}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#142114] shadow ring-1 ring-black/5 transition hover:bg-[#f3f7f1]"
                      >
                        <Minus className="h-5 w-5" />
                      </motion.button>
                      <span className="min-w-[3rem] text-center text-lg font-bold tabular-nums text-white">
                        {cartItem.quantity}
                      </span>
                      <motion.button
                        whileTap={{ scale: 0.9 }}
                        onClick={handleIncrease}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#22C55E] text-white shadow ring-1 ring-black/5 transition hover:bg-[#16A34A]"
                      >
                        <Plus className="h-5 w-5" />
                      </motion.button>
                    </motion.div>
                  )}
                </div>

                <WishlistButton
                  productId={product._id}
                  size={22}
                  className="h-auto w-16 shrink-0 rounded-2xl border border-white/12 bg-white/6 shadow-sm hover:bg-white/10"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {selectedHighlights.map(({ icon: Icon, label, sub, color, bg }) => (
                <div
                  key={label}
                  className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#1C2B1C] p-4 transition-all hover:shadow-md"
                >
                  <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${bg} dark:bg-white/5`}>
                    <Icon className={`h-5 w-5 ${color}`} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-bold text-white">{label}</span>
                    <span className="text-[10px] font-medium text-[var(--freshiby-text-muted)]">{sub}</span>
                  </div>
                </div>
              ))}
            </div>

            {product.description ? (
              <div className="rounded-2xl border border-white/10 bg-[#1C2B1C] p-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1E3A2A] text-[#4ADE80]">
                    <Flame className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#FBBF24]">
                      About this product
                    </h3>
                    <p className="mt-3 text-sm leading-7 text-[var(--freshiby-text-muted)]">{product.description}</p>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="rounded-2xl border border-white/10 bg-[#1C2B1C] p-5">
              <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-[#FBBF24]">
                {product.isIndependentSeller ? 'About the Seller' : 'Sold By'}
              </h3>
              <div className="flex items-center gap-4">
                <div className="relative flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/8">
                  {product.storeInfo?.logo ? (
                    <Image
                      src={getOptimizedImageUrl(product.storeInfo.logo, 160)}
                      fill
                      alt={product.storeInfo.name}
                      className="object-cover"
                      sizes="56px"
                      placeholder="blur"
                      blurDataURL={getBlurDataURL('#eef3ef')}
                    />
                  ) : product.isIndependentSeller && product.sellerInfo?.image ? (
                    <Image
                      src={getOptimizedImageUrl(product.sellerInfo.image, 160)}
                      fill
                      alt={product.sellerInfo.name}
                      className="object-cover"
                      sizes="56px"
                      placeholder="blur"
                      blurDataURL={getBlurDataURL('#eef3ef')}
                    />
                  ) : (
                    <Store className="h-6 w-6 text-[#4ADE80]" />
                  )}
                </div>
                <div className="flex-1">
                  <p className="text-base font-semibold text-white">
                    {product.storeInfo?.name || 'FRESHIBY Store'}
                  </p>
                  {product.isIndependentSeller && product.sellerInfo ? (
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 text-[var(--freshiby-text-muted)]" />
                      <span className="text-xs text-[var(--freshiby-text-muted)]">Independent Seller | {product.sellerInfo.name}</span>
                    </div>
                  ) : null}
                  {product.storeInfo?.description ? (
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--freshiby-text-muted)]">{product.storeInfo.description}</p>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-16 space-y-12">
          <ProductReviewsSection
            productId={product._id}
            productName={product.name}
            initialRating={product.rating}
            initialReviewCount={product.reviewCount}
          />

          <DynamicRecommendationCarousel
            title="Frequently Bought Together"
            context="frequently_bought_together"
            productId={product._id}
            icon="FBT"
            limit={8}
          />

          <DynamicRecommendationCarousel
            title="Similar Products"
            context="product_detail"
            productId={product._id}
            icon="SIM"
            limit={12}
          />
        </div>
      </div>
    </div>
  )
}

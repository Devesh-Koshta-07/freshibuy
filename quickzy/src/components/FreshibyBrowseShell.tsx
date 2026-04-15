'use client'

import {
  type WheelEvent as ReactWheelEvent,
  Suspense,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { LayoutGrid } from 'lucide-react'

import DeferredSection from './DeferredSection'
import HeroSection from './HeroSection'
import ProgressiveProductGrid from './ProgressiveProductGrid'
import Shelf from './Shelf'

import { CATEGORY_META } from '@/lib/dashboard/categoryMeta'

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

type CategoryEntry = (typeof CATEGORY_META)[number] & {
  itemCount: number
  previewImage?: string
  items: GroceryItem[]
}

const ALL_CATEGORY_SLUG = 'all'
const DynamicRecommendationCarousel = dynamic(() => import('./RecommendationCarousel'), {
  loading: () => (
    <div className="block min-w-0 w-full py-4">
      <div className="mb-4 flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 animate-pulse rounded-full bg-[#dbe5dc] dark:bg-white/10" />
          <div className="space-y-2">
            <div className="h-4 w-36 animate-pulse rounded-full bg-[#dbe5dc] dark:bg-white/10" />
            <div className="h-3 w-20 animate-pulse rounded-full bg-[#dbe5dc] dark:bg-white/10" />
          </div>
        </div>
      </div>
      <div className="flex gap-3.5 overflow-hidden pb-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={`recommendation-placeholder-${index}`}
            className="h-[260px] w-[180px] animate-pulse rounded-2xl bg-[#dbe5dc] dark:bg-white/10"
          />
        ))}
      </div>
    </div>
  ),
})

const railButtonMotion = {
  rest: { scale: 1 },
  hover: { scale: 1.02 },
  tap: { scale: 0.98 },
}

const parseNumericPrice = (value: string) => {
  const numeric = Number(value.replace(/[^\d.-]/g, '').trim())
  return Number.isFinite(numeric) ? numeric : Number.POSITIVE_INFINITY
}

const getEffectivePrice = (item: GroceryItem) => {
  const basePrice = parseNumericPrice(item.price)
  if (!Number.isFinite(basePrice)) return Number.POSITIVE_INFINITY

  const discount = item.discountPercent ?? 0
  return discount > 0 ? Math.round(basePrice * (1 - discount / 100)) : basePrice
}

const getUniqueStoreCount = (items: GroceryItem[]) =>
  new Set(items.map((item) => item.storeId ?? item.storeName ?? '').filter(Boolean)).size

const getDiscountedCount = (items: GroceryItem[]) =>
  items.filter((item) => {
    const discount = item.discountPercent ?? 0
    return typeof discount === 'number' && Number.isFinite(discount) && discount > 0
  }).length

const getUnderPriceItems = (items: GroceryItem[], maxPrice: number) =>
  items
    .filter((item) => getEffectivePrice(item) <= maxPrice)
    .sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b))

const getCheapestItems = (items: GroceryItem[]) =>
  [...items].sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b))

const getBiggestSavingsItems = (items: GroceryItem[]) =>
  [...items]
    .filter((item) => (item.discountPercent ?? 0) > 0)
    .sort((a, b) => {
      const discountDelta = (b.discountPercent ?? 0) - (a.discountPercent ?? 0)
      if (discountDelta !== 0) return discountDelta
      return getEffectivePrice(a) - getEffectivePrice(b)
    })

const getNewestItems = (items: GroceryItem[]) =>
  [...items].sort((a, b) => {
    const leftTimestamp = Date.parse(b.updatedAt ?? b.createdAt ?? '')
    const rightTimestamp = Date.parse(a.updatedAt ?? a.createdAt ?? '')

    if (Number.isFinite(leftTimestamp) && Number.isFinite(rightTimestamp) && leftTimestamp !== rightTimestamp) {
      return leftTimestamp - rightTimestamp
    }

    if (Number.isFinite(leftTimestamp)) return -1
    if (Number.isFinite(rightTimestamp)) return 1

    return b._id.localeCompare(a._id)
  })

export default function FreshibyBrowseShell({
  items,
  bestSellers,
}: {
  items: GroceryItem[]
  bestSellers: GroceryItem[]
}) {
  const [selectedCategory, setSelectedCategory] = useState<string>(ALL_CATEGORY_SLUG)
  const [, startTransition] = useTransition()
  const deferredCategory = useDeferredValue(selectedCategory)
  const railScrollRef = useRef<HTMLDivElement>(null)
  const railButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const router = useRouter()

  const categories = useMemo<CategoryEntry[]>(
    () =>
      CATEGORY_META.map((meta) => {
        const categoryItems = items.filter((item) => item.category === meta.name)
        return {
          ...meta,
          itemCount: categoryItems.length,
          previewImage: categoryItems[0]?.image,
          items: categoryItems,
        }
      }),
    [items],
  )

  const availableCategories = useMemo(
    () => categories.filter((category) => category.itemCount > 0),
    [categories],
  )

  const sidebarCategories = useMemo(
    () => [
      {
        slug: ALL_CATEGORY_SLUG,
        name: 'All',
        railLabel: 'All',
        title: 'All groceries across every live store and category',
        subtitle: 'Browse the full Freshiby catalog in one mixed marketplace view.',
        icon: LayoutGrid,
        accent: 'text-emerald-300',
        accentBg: 'bg-emerald-500/20',
        itemCount: items.length,
        previewImage: categories.find((category) => category.previewImage)?.previewImage,
      },
      ...categories,
    ],
    [categories, items.length],
  )

  const visibleCategorySlug = deferredCategory
  const isAllView = deferredCategory === ALL_CATEGORY_SLUG

  const activeCategory =
    categories.find((category) => category.slug === deferredCategory) ??
    availableCategories[0] ??
    categories[0]

  const featuredItems = useMemo(() => {
    if (isAllView) {
      return (bestSellers.length ? bestSellers : items).slice(0, 12)
    }

    if (!activeCategory) return bestSellers.slice(0, 8)

    const categoryItems = bestSellers.filter((item) => item.category === activeCategory.name)
    return (categoryItems.length ? categoryItems : activeCategory.items).slice(0, 8)
  }, [activeCategory, bestSellers, isAllView, items])

  const under99Items = useMemo(() => getUnderPriceItems(items, 99).slice(0, 12), [items])
  const cheapestItems = useMemo(() => getCheapestItems(items).slice(0, 12), [items])
  const biggestSavingsItems = useMemo(() => getBiggestSavingsItems(items).slice(0, 12), [items])
  const newestItems = useMemo(() => getNewestItems(items).slice(0, 12), [items])

  useEffect(() => {
    if (window.innerWidth < 1024) return

    const railNode = railScrollRef.current
    const activeButton = railButtonRefs.current[visibleCategorySlug]

    if (!railNode || !activeButton) return

    const nextTop = activeButton.offsetTop
    const nextBottom = nextTop + activeButton.offsetHeight
    const visibleTop = railNode.scrollTop
    const visibleBottom = visibleTop + railNode.clientHeight

    if (nextTop < visibleTop) {
      railNode.scrollTo({
        top: Math.max(0, nextTop - 12),
        behavior: 'smooth',
      })
      return
    }

    if (nextBottom > visibleBottom) {
      railNode.scrollTo({
        top: Math.min(
          railNode.scrollHeight - railNode.clientHeight,
          nextBottom - railNode.clientHeight + 12,
        ),
        behavior: 'smooth',
      })
    }
  }, [visibleCategorySlug])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const prefetchWork = () => {
      for (const category of availableCategories.slice(0, 4)) {
        router.prefetch(`/dashboard/category/${category.slug}`)
      }

      for (const item of items.slice(0, 8)) {
        router.prefetch(`/product/${item._id}`)
      }
    }

    if (typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(prefetchWork, { timeout: 1600 })
      return () => window.cancelIdleCallback(idleId)
    }

    const timeoutId = window.setTimeout(prefetchWork, 900)
    return () => window.clearTimeout(timeoutId)
  }, [availableCategories, items, router])

  const handleRailWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (window.innerWidth < 1024) return

    const railNode = railScrollRef.current
    if (!railNode) return

    const maxScrollTop = railNode.scrollHeight - railNode.clientHeight
    if (maxScrollTop <= 0) return

    railNode.scrollTop = Math.min(maxScrollTop, Math.max(0, railNode.scrollTop + event.deltaY))
    event.preventDefault()
  }

  const handleCategorySelect = (slug: string) => {
    startTransition(() => {
      setSelectedCategory(slug)
    })

    window.requestAnimationFrame(() => {
      const target = document.getElementById('freshiby-dashboard-workspace')
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  return (
    <main className="min-h-screen bg-[#f4f6f1] dark:bg-[#0b1110]">
      <section className="w-full pb-20 pt-6 sm:pt-8">
        <HeroSection />

        <div className="mt-5 px-2 sm:px-4 lg:flex lg:items-start lg:gap-4 lg:px-4 xl:px-5">
          <aside className="z-20 lg:sticky lg:top-24 lg:h-[calc(100svh-6rem)] lg:w-[104px] lg:min-w-[104px] lg:shrink-0">
            <div className="overflow-hidden rounded-[1.85rem] border border-[#dbe5dc] bg-[linear-gradient(180deg,rgba(255,255,255,0.9)_0%,rgba(246,249,247,0.96)_100%)] shadow-[0_26px_70px_-44px_rgba(7,26,19,0.18)] dark:border-white/10 dark:bg-[linear-gradient(180deg,rgba(12,18,16,0.82)_0%,rgba(9,15,13,0.92)_100%)] lg:flex lg:h-full lg:w-full lg:flex-col">
              <div className="border-b border-[#e4ebe4] px-4 py-4 dark:border-white/8">
                <p className="text-center text-[10px] font-semibold uppercase tracking-[0.28em] text-[#587264] dark:text-white/[0.52]">
                  Aisles
                </p>
              </div>

              <div
                ref={railScrollRef}
                onWheel={handleRailWheel}
                className="flex gap-2 overflow-x-auto px-3 py-3 [scrollbar-color:#7cab61_transparent] [scrollbar-width:thin] [-ms-overflow-style:none] [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#7cab61] lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain"
              >
                {sidebarCategories.map((category) => {
                  const isActive = category.slug === visibleCategorySlug
                  const Icon = category.icon

                  return (
                    <motion.button
                      key={category.slug}
                      ref={(node) => {
                        railButtonRefs.current[category.slug] = node
                      }}
                      type="button"
                      variants={railButtonMotion}
                      initial="rest"
                      animate="rest"
                      whileHover="hover"
                      whileTap="tap"
                      aria-pressed={isActive}
                      onClick={() => handleCategorySelect(category.slug)}
                      className={`relative flex w-[84px] shrink-0 flex-col items-center gap-2 rounded-[1.2rem] border px-2 py-3 text-center transition-all duration-200 lg:w-full ${
                        isActive
                          ? 'border-[#cfe0d2] bg-white shadow-[0_18px_32px_-24px_rgba(8,28,20,0.18)] dark:border-white/12 dark:bg-white/[0.08]'
                          : 'border-transparent bg-transparent hover:border-[#dde5db] hover:bg-white/[0.72] dark:hover:border-white/8 dark:hover:bg-white/5'
                      }`}
                    >
                      {isActive ? (
                        <span className="absolute inset-x-4 bottom-0 h-[3px] rounded-t-full bg-[#6ea83b] lg:inset-x-auto lg:bottom-3 lg:left-0 lg:top-3 lg:h-auto lg:w-[3px] lg:rounded-r-full lg:rounded-l-none" />
                      ) : null}

                      <div className="grid h-11 w-11 place-items-center overflow-hidden rounded-[0.95rem] border border-[#e8eeea] bg-white shadow-[0_14px_24px_-20px_rgba(15,23,20,0.3)] dark:border-white/8 dark:bg-[#121816]">
                        <div className={`grid h-full w-full place-items-center ${category.accentBg}`}>
                          <Icon className={`h-4 w-4 ${category.accent}`} />
                        </div>
                      </div>

                      <span className="max-w-[68px] overflow-hidden text-[0.68rem] font-semibold leading-[1.08] tracking-[-0.02em] text-[#1b2d23] [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] dark:text-white">
                        {category.railLabel}
                      </span>
                    </motion.button>
                  )
                })}
              </div>
            </div>
          </aside>

          <div className="min-w-0 space-y-6 lg:flex-1">
            <section
              id="freshiby-dashboard-workspace"
              className="overflow-hidden rounded-[2.3rem] border border-[#dbe5dc] bg-[linear-gradient(180deg,rgba(255,255,255,0.92)_0%,rgba(248,250,247,0.98)_100%)] shadow-[0_34px_90px_-54px_rgba(8,28,20,0.24)] dark:border-white/10 dark:bg-[linear-gradient(180deg,rgba(13,20,18,0.96)_0%,rgba(9,15,13,0.98)_100%)]"
            >
              <div className="min-w-0 p-3 sm:p-4 lg:p-5 xl:p-6">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={deferredCategory}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-8"
                  >
                    {isAllView ? (
                      <>
                        <div id="explore-categories" className="scroll-mt-32" />

                        <section className="rounded-[1.95rem] border border-[#dbe5dc] bg-[linear-gradient(180deg,rgba(255,255,255,0.94)_0%,rgba(248,250,247,0.98)_100%)] p-3 shadow-[0_24px_60px_-44px_rgba(8,28,20,0.18)] dark:border-white/10 dark:bg-[linear-gradient(180deg,rgba(16,24,21,0.94)_0%,rgba(10,16,14,0.98)_100%)] sm:p-4 lg:p-5">
                          <div className="flex flex-col gap-5">
                            <div className="min-w-0 rounded-[1.55rem] border border-[#dfe7e0] bg-white/[0.72] px-3 sm:px-4 dark:border-white/8 dark:bg-black/10">
                              <DynamicRecommendationCarousel
                                title="Recommended for you"
                                context="homepage"
                                icon="AI"
                                limit={10}
                                variant="top"
                              />
                            </div>

                            <div className="min-w-0 rounded-[1.55rem] border border-[#dfe7e0] bg-white/[0.72] px-3 sm:px-4 dark:border-white/8 dark:bg-black/10">
                              <DynamicRecommendationCarousel
                                title="AI value picks"
                                context="homepage"
                                icon="Rs"
                                limit={10}
                                variant="value"
                              />
                            </div>

                            <div className="min-w-0 rounded-[1.55rem] border border-[#dfe7e0] bg-white/[0.72] px-3 sm:px-4 dark:border-white/8 dark:bg-black/10">
                              <DynamicRecommendationCarousel
                                title="AI basket add-ons"
                                context="homepage"
                                icon="+"
                                limit={10}
                                variant="basket"
                              />
                            </div>
                          </div>
                        </section>

                        <Shelf
                          id="all-best-sellers"
                          eyebrow="Best sellers"
                          title="Most ordered across Freshiby"
                          subtitle="Popular products from different stores and categories, surfaced in one fast strip."
                          items={featuredItems}
                        />

                        <DeferredSection minHeight={340}>
                          <Shelf
                            id="newly-added"
                            eyebrow="Fresh arrivals"
                            title="Newly added on Freshiby"
                            subtitle="The latest products added by live stores across every aisle, collected into one fresh lane."
                            items={newestItems}
                          />
                        </DeferredSection>

                        <DeferredSection minHeight={340}>
                          <Shelf
                            id="under-99"
                            eyebrow="Budget finds"
                            title="Under Rs 99"
                            subtitle="Quick add-ons and affordable staples from across the marketplace."
                            items={under99Items}
                          />
                        </DeferredSection>

                        <DeferredSection minHeight={340}>
                          <Shelf
                            id="cheapest-items"
                            eyebrow="Cheapest first"
                            title="Lowest price items on Freshiby"
                            subtitle="A full-site cheapest-items lane when you want to scan pure value."
                            items={cheapestItems}
                          />
                        </DeferredSection>

                        {biggestSavingsItems.length ? (
                          <DeferredSection minHeight={340}>
                            <Shelf
                              id="biggest-savings"
                              eyebrow="Deals"
                              title="Biggest savings live now"
                              subtitle="Products with the strongest discounts across every active aisle."
                              items={biggestSavingsItems}
                            />
                          </DeferredSection>
                        ) : null}

                        <DeferredSection minHeight={520}>
                          <AllInventorySection
                            items={items}
                            categoryCount={availableCategories.length}
                            storeCount={getUniqueStoreCount(items)}
                          />
                        </DeferredSection>
                      </>
                    ) : (
                      <>
                        {featuredItems.length ? (
                          <Shelf
                            id={`featured-${activeCategory?.slug ?? 'category'}`}
                            eyebrow="Top picks"
                            title={`Best sellers in ${activeCategory?.railLabel ?? 'this aisle'}`}
                            subtitle="Most relevant products for this aisle, including items from different stores."
                            items={featuredItems}
                            browseHref={`#freshiby-category-${activeCategory?.slug ?? 'category'}`}
                            browseLabel="View aisle"
                          />
                        ) : null}

                        <div id="explore-categories" className="scroll-mt-32" />

                        <div id="freshiby-browse-sections" className="space-y-8">
                          <Suspense fallback={null}>
                            <CategorySection category={activeCategory} />
                          </Suspense>
                        </div>
                      </>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </section>
          </div>
        </div>
      </section>
    </main>
  )
}

function AllInventorySection({
  items,
  categoryCount,
  storeCount,
}: {
  items: GroceryItem[]
  categoryCount: number
  storeCount: number
}) {
  return (
    <section
      id="all-groceries"
      className="rounded-[2rem] border border-[#dbe5dc] bg-[linear-gradient(180deg,rgba(255,255,255,0.96)_0%,rgba(248,250,247,0.98)_100%)] p-5 shadow-[0_24px_60px_-44px_rgba(8,28,20,0.16)] dark:border-white/10 dark:bg-[linear-gradient(180deg,rgba(14,22,19,0.94)_0%,rgba(10,16,14,0.98)_100%)] sm:p-6"
    >
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-3xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#66816f] dark:text-white/50">
            Full catalog
          </p>
          <h2 className="mt-2 text-[1.8rem] font-semibold tracking-[-0.045em] text-[#10251b] dark:text-white sm:text-[2.2rem]">
            All available groceries across every store and category
          </h2>
          <p className="mt-3 text-sm leading-7 text-[#62796b] dark:text-white/[0.56] sm:text-base">
            This is the full Freshiby storefront view: mixed categories, multiple stores, and every live product in one
            place.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <InventoryBadge label="Items" value={String(items.length)} />
          <InventoryBadge label="Stores" value={String(storeCount)} />
          <InventoryBadge label="Categories" value={String(categoryCount)} />
          <InventoryBadge label="Deals" value={String(getDiscountedCount(items))} />
        </div>
      </div>

      <div className="mt-6">
        <ProgressiveProductGrid items={items} initialCount={15} incrementCount={10} />
      </div>
    </section>
  )
}

function InventoryBadge({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-full border border-[#dbe6dc] bg-white px-4 py-2 text-sm font-semibold text-[#224032] shadow-[0_14px_28px_-22px_rgba(8,28,20,0.14)] dark:border-white/10 dark:bg-white/[0.04] dark:text-white">
      {value} {label}
    </div>
  )
}

function CategorySection({ category }: { category?: CategoryEntry }) {
  if (!category) return null

  const CategoryIcon = category.icon
  const inStockCount = category.items.filter((item) => (item.stock ?? 0) > 0).length
  const dealCount = getDiscountedCount(category.items)
  const storeCount = getUniqueStoreCount(category.items)

  return (
    <section
      id={`freshiby-category-${category.slug}`}
      className="rounded-[2rem] border border-[#dbe5dc] bg-[linear-gradient(180deg,rgba(255,255,255,0.96)_0%,rgba(248,250,247,0.98)_100%)] p-5 shadow-[0_24px_60px_-44px_rgba(8,28,20,0.16)] dark:border-white/10 dark:bg-[linear-gradient(180deg,rgba(14,22,19,0.94)_0%,rgba(10,16,14,0.98)_100%)] sm:p-6"
    >
      <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#dfe7dc] bg-[#f3f7f1] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#5f7a68] dark:border-white/10 dark:bg-white/[0.06] dark:text-white/70">
            <CategoryIcon className={`h-3.5 w-3.5 ${category.accent}`} />
            {category.railLabel}
          </div>

          <h3 className="mt-4 text-[1.85rem] font-semibold leading-[0.98] tracking-[-0.045em] text-[#10251b] dark:text-white sm:text-[2.35rem]">
            {category.title}
          </h3>

          <p className="mt-3 max-w-2xl text-sm leading-7 text-[#62796b] dark:text-white/[0.58] sm:text-base">
            {category.subtitle}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3 xl:min-w-[24rem]">
          <SectionMetric value={`${category.itemCount}`} label="Items" />
          <SectionMetric value={`${inStockCount}`} label="In stock" />
          <SectionMetric value={`${Math.max(storeCount, dealCount)}`} label={storeCount ? 'Stores' : 'Deals'} />
        </div>
      </div>

      {category.itemCount ? (
        <div className="mt-6">
          <ProgressiveProductGrid items={category.items} initialCount={12} incrementCount={8} />
        </div>
      ) : (
        <div className="mt-6 rounded-[1.5rem] border border-dashed border-[#d9e1d8] bg-[#f8faf7] p-5 text-sm text-[#607268] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/60">
          No products available in this aisle yet.
        </div>
      )}
    </section>
  )
}

function SectionMetric({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-[1.2rem] border border-[#e3ebe5] bg-white/[0.88] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] dark:border-white/8 dark:bg-white/[0.03]">
      <p className="text-[1.25rem] font-semibold tracking-[-0.04em] text-[#10251b] dark:text-white">{value}</p>
      <p className="mt-1 text-xs font-medium uppercase tracking-[0.18em] text-[#6f8578] dark:text-white/[0.48]">
        {label}
      </p>
    </div>
  )
}

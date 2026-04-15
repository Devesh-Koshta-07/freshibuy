'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import CategorySidebar from './CategorySidebar'
import GroceryItemCard from './GroceryItemCard'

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

type DashboardCategoryExplorerProps = {
  items: GroceryItem[]
  sectionId?: string
}

export default function DashboardCategoryExplorer({
  items,
  sectionId = 'explore-categories',
}: DashboardCategoryExplorerProps) {
  const categories = useMemo(
    () =>
      CATEGORY_META.map((meta) => {
        const categoryItems = items.filter((item) => item.category === meta.name)
        return {
          ...meta,
          itemCount: categoryItems.length,
          previewImage: categoryItems[0]?.image,
          items: categoryItems.slice(0, 6),
        }
      }),
    [items],
  )

  const activeCategory =
    categories.find((category) => category.itemCount > 0) ?? categories[0]

  if (!activeCategory) return null

  const ActiveIcon = activeCategory.icon

  return (
    <section
      id={sectionId}
      className="mx-auto w-[92%] max-w-[92rem] scroll-mt-28 pb-16 pt-8 sm:pt-10"
    >
      <div className="grid gap-6 lg:grid-cols-[11.5rem_minmax(0,1fr)]">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <CategorySidebar categories={categories} activeSlug={activeCategory.slug} />
        </div>

        <div className="overflow-hidden rounded-[2rem] border border-[#dfe5de] bg-[linear-gradient(180deg,#ffffff_0%,#f7f8f6_100%)] shadow-[0_24px_60px_-42px_rgba(15,23,20,0.18)] dark:border-white/10 dark:bg-[linear-gradient(180deg,#0f1814_0%,#09100d_100%)]">
          <div className="min-w-0 bg-[radial-gradient(circle_at_top_right,rgba(105,183,52,0.08),transparent_24%),radial-gradient(circle_at_18%_18%,rgba(255,255,255,0.04),transparent_22%)] p-5 sm:p-6 lg:p-8">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div className="max-w-3xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#dfe7dc] bg-[#f3f7f1] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#5f7a68] dark:border-white/10 dark:bg-white/6 dark:text-white/70">
                  <ActiveIcon className={`h-3.5 w-3.5 ${activeCategory.accent}`} />
                  Category preview
                </div>
                <h3 className="mt-4 text-[2.1rem] font-semibold leading-[0.98] tracking-[-0.05em] text-[#15271e] dark:text-white sm:text-[2.8rem] lg:text-[3.4rem]">
                  Buy {activeCategory.name} Online
                </h3>
                <p className="mt-4 max-w-2xl text-sm leading-7 text-[#5f6e64] dark:text-white/62 sm:text-base sm:leading-8">
                  {activeCategory.subtitle}
                </p>
                <p className="mt-4 text-xs font-semibold uppercase tracking-[0.22em] text-[#7d8b82] dark:text-white/38">
                  {activeCategory.itemCount > 0
                    ? `${activeCategory.itemCount} products available in this aisle`
                    : 'This aisle is ready for new products'}
                </p>
              </div>

              <Link
                href={`/dashboard/category/${activeCategory.slug}`}
                className="group inline-flex items-center gap-2 self-start rounded-full bg-[#16281f] px-5 py-3 text-sm font-semibold text-white shadow-[0_18px_38px_-24px_rgba(15,23,20,0.35)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#203328] dark:bg-white dark:text-[#10251b] dark:hover:bg-[#eef6f0]"
              >
                Open category page
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
            </div>

            {activeCategory.itemCount > 0 ? (
              <div className="mt-8 grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
                {activeCategory.items.map((item) => (
                  <GroceryItemCard key={item._id} item={item} />
                ))}
              </div>
            ) : (
              <div className="mt-8 rounded-[1.75rem] border border-dashed border-[#d6dfd4] bg-[#f8faf7] p-6 text-[#5f6e64] dark:border-white/14 dark:bg-white/[0.03] dark:text-white/70">
                <p className="text-lg font-semibold tracking-[-0.02em] text-[#15271e] dark:text-white">
                  No products in {activeCategory.railLabel} yet.
                </p>
                <p className="mt-2 max-w-2xl text-sm leading-7 text-[#6c796f] dark:text-white/54">
                  The category page is ready. As soon as products are added to this aisle, shoppers will see them here
                  and on the dedicated category page.
                </p>
                <Link
                  href={`/dashboard/category/${activeCategory.slug}`}
                  className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#d6ded4] bg-white px-4 py-2 text-sm font-semibold text-[#15271e] transition hover:bg-[#f3f6f1] dark:border-white/12 dark:bg-white/8 dark:text-white dark:hover:bg-white/12"
                >
                  View empty aisle
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

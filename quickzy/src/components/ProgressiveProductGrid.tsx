'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import GroceryItemCard from './GroceryItemCard'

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

export default function ProgressiveProductGrid({
  items,
  initialCount = 12,
  incrementCount = 10,
  className = 'grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-4 min-[1700px]:grid-cols-5',
}: {
  items: GroceryItem[]
  initialCount?: number
  incrementCount?: number
  className?: string
}) {
  const [visibleCount, setVisibleCount] = useState(() => Math.min(initialCount, items.length))
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!sentinelRef.current || visibleCount >= items.length || typeof IntersectionObserver === 'undefined') {
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries
        if (!entry?.isIntersecting) return

        setVisibleCount((current) => Math.min(items.length, current + incrementCount))
      },
      { rootMargin: '420px 0px' },
    )

    observer.observe(sentinelRef.current)
    return () => observer.disconnect()
  }, [incrementCount, items.length, visibleCount])

  const safeVisibleCount = Math.min(visibleCount, items.length)
  const visibleItems = useMemo(() => items.slice(0, safeVisibleCount), [items, safeVisibleCount])

  return (
    <>
      <div className={className}>
        {visibleItems.map((item) => (
          <div key={item._id} style={{ contentVisibility: 'auto', containIntrinsicSize: '340px' }}>
            <GroceryItemCard item={item} />
          </div>
        ))}
      </div>

      {safeVisibleCount < items.length ? (
        <div ref={sentinelRef} className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-4 min-[1700px]:grid-cols-5">
          {Array.from({ length: Math.min(incrementCount, items.length - safeVisibleCount) }).map((_, index) => (
            <div
              key={`progressive-placeholder-${index}`}
              className="h-[340px] animate-pulse rounded-[1.6rem] border border-[#dce5dd] bg-white/70 dark:border-[#24342d] dark:bg-white/5"
            />
          ))}
        </div>
      ) : null}
    </>
  )
}

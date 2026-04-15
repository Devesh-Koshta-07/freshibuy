'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Heart, Sparkles } from 'lucide-react'

import GroceryItemCard from '@/components/GroceryItemCard'

interface Product {
  _id: string
  name: string
  category: string
  price: string
  originalPrice?: number
  unit: string
  image: string
  discountPercent?: number
  stock?: number
  rating?: number
  reviewCount?: number
}

export default function WishlistGrid({ products: initialProducts }: { products: Product[] }) {
  const [products, setProducts] = useState(initialProducts)
  const productCountLabel = useMemo(
    () => `${products.length} saved item${products.length === 1 ? '' : 's'}`,
    [products.length],
  )

  return (
    <main className="freshiby-luxe-page px-4 pb-16 pt-28 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <section className="freshiby-luxe-panel px-6 py-8 sm:px-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-red-300/16 bg-red-400/10 px-4 py-2 text-[0.74rem] font-semibold uppercase tracking-[0.24em] text-red-100">
                <Heart className="h-4 w-4" />
                Wishlist
              </div>
              <h1 className="mt-5 text-3xl font-bold tracking-[-0.05em] text-white sm:text-[3rem]">
                Your saved favorites
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-8 text-white/58 sm:text-[1.02rem]">
                Keep your go-to groceries close, then move them back into cart whenever you want the faster refill flow.
              </p>
            </div>

            <div className="freshiby-luxe-chip text-sm font-semibold text-white/78">{productCountLabel}</div>
          </div>
        </section>

        <div className="mt-8">
          {products.length === 0 ? (
            <div className="freshiby-luxe-panel-strong flex flex-col items-center justify-center px-6 py-24 text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-full border border-red-300/16 bg-red-400/10 text-red-100 shadow-[0_18px_36px_-22px_rgba(248,113,113,0.55)]">
                <Heart className="h-10 w-10" />
              </div>
              <h2 className="mt-6 text-2xl font-bold text-white">Your wishlist is empty</h2>
              <p className="mt-3 max-w-md text-sm leading-7 text-white/54">
                Save anything you love from the catalog and it will stay here for the next restock, late-night reorder, or impulse add.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/dashboard"
                  className="inline-flex items-center rounded-full bg-gradient-to-r from-emerald-500 to-green-400 px-6 py-3 text-sm font-semibold text-white shadow-[0_18px_40px_-24px_rgba(34,197,94,0.58)] transition hover:-translate-y-0.5"
                >
                  Browse products
                </Link>
                <div className="freshiby-luxe-chip text-xs uppercase tracking-[0.22em] text-white/48">
                  <Sparkles className="h-4 w-4 text-emerald-300" />
                  One tap saves the good stuff
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
              {products.map((product) => (
                <GroceryItemCard
                  key={product._id}
                  item={product}
                  initialWishlisted
                  onWishlistToggle={(productId, wishlisted) => {
                    if (!wishlisted) {
                      setProducts((prev) => prev.filter((entry) => entry._id !== productId))
                    }
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  )
}

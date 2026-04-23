'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ShoppingBag, Plus, Sparkles, Loader2 } from 'lucide-react'
import Image from 'next/image'
import { useDispatch } from 'react-redux'
import toast from 'react-hot-toast'
import { addToCart } from '@/redux/cartSlice'

type SuggestedItem = {
  _id: string
  name: string
  price: number
  unit: string
  image: string
  category?: string
  discount?: number
}

/**
 * CartSuggestions — "Complete Your Cart" FBT (Frequently Bought Together) strip.
 * Fetches AI-driven combo recommendations based on current cart items
 * and displays them as a horizontal scroll strip with one-click add.
 */
export default function CartSuggestions({ cartItemIds }: { cartItemIds: string[] }) {
  const [suggestions, setSuggestions] = useState<SuggestedItem[]>([])
  const [loading, setLoading] = useState(true)
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set())
  const dispatch = useDispatch()

  const fetchSuggestions = useCallback(async () => {
    if (cartItemIds.length === 0) {
      setSuggestions([])
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      const idsParam = cartItemIds.slice(0, 10).join(',')
      const res = await fetch(
        `/api/recommendations?context=cart&cartItems=${encodeURIComponent(idsParam)}&limit=8`,
        { credentials: 'include' },
      )
      if (!res.ok) throw new Error('Failed to load')
      const data = await res.json()
      const items: SuggestedItem[] = (data.recommendations || data.items || [])
        .filter((item: any) => !cartItemIds.includes(item._id))
        .slice(0, 8)
        .map((item: any) => ({
          _id: item._id,
          name: item.name || item.productName || 'Product',
          price: item.price || item.salePrice || 0,
          unit: item.unit || '1 pc',
          image: item.image || item.images?.[0] || '/placeholder-grocery.png',
          category: item.category,
          discount: item.discount || 0,
        }))
      setSuggestions(items)
    } catch {
      setSuggestions([])
    } finally {
      setLoading(false)
    }
  }, [cartItemIds])

  useEffect(() => {
    void fetchSuggestions()
  }, [fetchSuggestions])

  const handleAddToCart = (item: SuggestedItem) => {
    dispatch(
      addToCart({
        _id: item._id,
        name: item.name,
        price: String(item.price),
        image: item.image,
        unit: item.unit,
        category: item.category || '',
        quantity: 1,
      }),
    )
    setAddedIds((prev) => new Set(prev).add(item._id))
    toast.success(`${item.name} added!`)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-6">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-500/50" />
      </div>
    )
  }

  if (suggestions.length === 0) return null

  const totalSavings = suggestions.reduce((sum, item) => sum + (item.discount || 0), 0)

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
      className="mt-6 rounded-[1.75rem] border border-white/35 bg-white/60 p-5 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5"
    >
      {/* Header */}
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-green-400 shadow-[0_10px_24px_-10px_rgba(34,197,94,0.4)]">
          <ShoppingBag className="h-4 w-4 text-white" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-[#052614] dark:text-white">
            Complete Your Cart
          </h3>
          <p className="text-[11px] text-[#6b8176] dark:text-white/40">
            Frequently bought together
            {totalSavings > 0 && (
              <span className="ml-1 font-semibold text-emerald-600 dark:text-emerald-300">
                · Save up to ₹{totalSavings}
              </span>
            )}
          </p>
        </div>
        <Sparkles className="ml-auto h-4 w-4 text-amber-400" />
      </div>

      {/* Horizontal scroll */}
      <div className="scrollbar-none -mx-1 flex gap-3 overflow-x-auto pb-2">
        <AnimatePresence>
          {suggestions.map((item, index) => {
            const isAdded = addedIds.has(item._id)
            return (
              <motion.div
                key={item._id}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: index * 0.04 }}
                className="group flex w-[140px] shrink-0 flex-col rounded-2xl border border-white/30 bg-white/70 p-3 shadow-sm transition hover:shadow-md dark:border-white/8 dark:bg-white/4 dark:hover:bg-white/6"
              >
                {/* Image */}
                <div className="relative mx-auto mb-2 h-20 w-20 overflow-hidden rounded-xl bg-emerald-50/50 dark:bg-white/5">
                  <Image
                    src={item.image}
                    alt={item.name}
                    fill
                    className="object-contain p-1"
                    sizes="80px"
                  />
                </div>

                {/* Details */}
                <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-[#052614] dark:text-white">
                  {item.name}
                </p>
                <p className="mt-0.5 text-[10px] text-[#6b8176] dark:text-white/35">
                  {item.unit}
                </p>

                {/* Price + Add */}
                <div className="mt-auto flex items-center justify-between pt-2">
                  <span className="text-xs font-bold text-[#052614] dark:text-white">
                    ₹{item.price}
                  </span>
                  <button
                    onClick={() => handleAddToCart(item)}
                    disabled={isAdded}
                    className={`flex h-7 w-7 items-center justify-center rounded-xl transition ${
                      isAdded
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                        : 'bg-emerald-500 text-white shadow-[0_8px_18px_-8px_rgba(34,197,94,0.5)] hover:bg-emerald-600'
                    }`}
                  >
                    {isAdded ? (
                      <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}>✓</motion.span>
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

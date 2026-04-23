'use client'

import { useCallback, useEffect, useState } from 'react'
import Image from 'next/image'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronLeft, ChevronRight, Loader2, Plus, ShoppingBag, Sparkles, Zap } from 'lucide-react'
import { useDispatch } from 'react-redux'
import { addToCart } from '@/redux/cartSlice'
import type { AppDispatch } from '@/redux/store'
import toast from 'react-hot-toast'

type ComboItem = {
  _id: string
  name: string
  price: string
  image: string
  unit: string
  category: string
}

type Combo = {
  _id: string
  title: string
  occasion?: string
  items: ComboItem[]
  totalPrice: number
  savings: number
}

const money = (v: number) =>
  `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(v)}`

export default function ComboStrip() {
  const dispatch = useDispatch<AppDispatch>()
  const [combos, setCombos] = useState<Combo[]>([])
  const [loading, setLoading] = useState(true)
  const [scrollPos, setScrollPos] = useState(0)

  const loadCombos = useCallback(async () => {
    try {
      const res = await fetch('/api/recommendations?context=combos&limit=8', {
        credentials: 'include',
      })
      const data = await res.json()
      if (res.ok && Array.isArray(data.combos)) {
        setCombos(data.combos)
      } else if (res.ok && Array.isArray(data.items)) {
        // Fallback: build mini combos from recommended items
        const items = data.items as ComboItem[]
        const builtCombos: Combo[] = []
        for (let i = 0; i + 2 < items.length; i += 3) {
          const group = items.slice(i, i + 3)
          const total = group.reduce(
            (s, itm) => s + parseFloat(itm.price.replace(/[^\d.]/g, '') || '0'),
            0,
          )
          builtCombos.push({
            _id: `combo-${i}`,
            title: `${group[0]?.category || 'Smart'} Combo`,
            items: group,
            totalPrice: total,
            savings: Math.round(total * 0.1),
          })
        }
        setCombos(builtCombos)
      }
    } catch {
      /* silently fail — this is a supplementary widget */
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadCombos()
  }, [loadCombos])

  const addAllToCart = (combo: Combo) => {
    for (const item of combo.items) {
      dispatch(
        addToCart({
          _id: item._id,
          name: item.name,
          price: item.price,
          image: item.image,
          unit: item.unit,
          category: item.category,
          quantity: 1,
        }),
      )
    }
    toast.success(`Added ${combo.items.length} items from "${combo.title}" to cart`)
  }

  const scroll = (direction: 'left' | 'right') => {
    const container = document.getElementById('combo-strip-scroll')
    if (!container) return
    const scrollAmount = 340
    container.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    })
    setScrollPos(container.scrollLeft + (direction === 'left' ? -scrollAmount : scrollAmount))
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-400/40" />
      </div>
    )
  }

  if (combos.length === 0) return null

  return (
    <section className="relative">
      {/* Section Header */}
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 shadow-sm">
            <Zap className="h-5 w-5 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">⚡ Smart Combos</h2>
            <p className="text-xs text-white/35">AI-built meal and occasion bundles</p>
          </div>
        </div>

        <div className="flex gap-1.5">
          <button
            onClick={() => scroll('left')}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/40 transition hover:bg-white/10 hover:text-white/70"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={() => scroll('right')}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/40 transition hover:bg-white/10 hover:text-white/70"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Horizontal Scroll */}
      <div
        id="combo-strip-scroll"
        className="flex gap-4 overflow-x-auto pb-3 scrollbar-hide"
        style={{ scrollSnapType: 'x mandatory' }}
      >
        <AnimatePresence>
          {combos.map((combo, idx) => (
            <motion.div
              key={combo._id}
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.06 }}
              className="group relative w-[320px] shrink-0 overflow-hidden rounded-[1.5rem] border border-white/10 bg-[linear-gradient(180deg,rgba(28,43,28,0.96)_0%,rgba(15,26,15,0.98)_100%)] p-5 shadow-[0_20px_55px_-40px_rgba(0,0,0,0.4)] backdrop-blur-xl transition hover:-translate-y-0.5 hover:shadow-[0_28px_68px_-48px_rgba(0,0,0,0.5)]"
              style={{ scrollSnapAlign: 'start' }}
            >
              <div
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity group-hover:opacity-100"
                style={{
                  background:
                    'radial-gradient(circle at 10% 0%, rgba(34,197,94,0.15), transparent 50%)',
                }}
              />

              <div className="relative">
                {/* Combo Title */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-white">{combo.title}</p>
                    {combo.occasion && (
                      <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-violet-300">
                        <Sparkles className="h-3 w-3" />
                        {combo.occasion}
                      </span>
                    )}
                  </div>
                  {combo.savings > 0 && (
                    <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
                      Save {money(combo.savings)}
                    </span>
                  )}
                </div>

                {/* Item Preview Grid */}
                <div className="mt-4 flex gap-2">
                  {combo.items.slice(0, 4).map((item) => (
                    <div
                      key={item._id}
                      className="flex h-[60px] w-[60px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/8 bg-white/5"
                    >
                      <Image
                        src={item.image}
                        alt={item.name}
                        width={48}
                        height={48}
                        className="object-contain p-1"
                      />
                    </div>
                  ))}
                  {combo.items.length > 4 && (
                    <div className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-xl border border-white/8 bg-white/5 text-xs font-bold text-white/30">
                      +{combo.items.length - 4}
                    </div>
                  )}
                </div>

                {/* Item Names */}
                <p className="mt-3 line-clamp-2 text-xs text-white/35">
                  {combo.items.map((i) => i.name).join(' · ')}
                </p>

                {/* Price + CTA */}
                <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/8 pt-3">
                  <div>
                    <p className="text-lg font-extrabold tabular-nums text-white">
                      {money(combo.totalPrice)}
                    </p>
                    <p className="text-[10px] text-white/30">{combo.items.length} items</p>
                  </div>
                  <button
                    onClick={() => addAllToCart(combo)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 px-4 py-2.5 text-xs font-bold text-white shadow-[0_12px_28px_-14px_rgba(34,197,94,0.45)] transition hover:-translate-y-0.5"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    Add All
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </section>
  )
}

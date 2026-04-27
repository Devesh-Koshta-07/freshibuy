"use client"

import { useCallback, useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import dynamic from "next/dynamic"

/**
 * FRESHIBY AI Dynamic Aisles
 *
 * Fetches a personalized page layout from the Aisle Generator AI and renders
 * each aisle as a RecommendationCarousel. Every user sees a completely
 * different set of aisles on every visit.
 *
 * Falls back to static default aisles when the ML service is unavailable.
 */

const DynamicRecommendationCarousel = dynamic(
  () => import("./RecommendationCarousel"),
  {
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
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={`aisle-skeleton-${i}`}
              className="h-[260px] w-[180px] shrink-0 animate-pulse rounded-2xl bg-[#dbe5dc] dark:bg-white/10"
            />
          ))}
        </div>
      </div>
    ),
  },
)

interface Aisle {
  id: string
  title: string
  subtitle: string
  type: "carousel" | "grid" | "combo" | "banner"
  products: string[]
  priority: number
  icon: string
}

interface AisleLayoutResponse {
  user_id: string
  aisles: Aisle[]
  aisle_count: number
  generated_at: string
  error?: string
}

// Map aisle IDs to RecommendationCarousel context types
const AISLE_CONTEXT_MAP: Record<string, string> = {
  hero_banner: "trending",
  reorder_soon: "reorder",
  for_you: "homepage",
  new_for_you: "new-arrivals",
  trending: "trending",
  day_special: "time-based",
  combo_strip: "combos",
  complete_cart: "frequently_bought_together",
  search_zero: "search-zero",
  budget_picks: "homepage",
}

// Static fallback aisles when ML service is unavailable
const FALLBACK_AISLES: Aisle[] = [
  {
    id: "trending",
    title: "Trending Now",
    subtitle: "Popular products this week",
    type: "carousel",
    products: ["placeholder"],
    priority: 1,
    icon: "🔥",
  },
  {
    id: "for_you",
    title: "Recommended for You",
    subtitle: "Based on your preferences",
    type: "carousel",
    products: ["placeholder"],
    priority: 2,
    icon: "✨",
  },
  {
    id: "budget_picks",
    title: "Budget Friendly Picks",
    subtitle: "Great deals under ₹99",
    type: "carousel",
    products: ["placeholder"],
    priority: 3,
    icon: "💰",
  },
]

export default function DynamicAisles({
  page = "dashboard",
  cartItems = [],
  city = "",
}: {
  page?: string
  cartItems?: string[]
  city?: string
}) {
  const { data: session } = useSession()
  const [aisles, setAisles] = useState<Aisle[]>([])
  const [loading, setLoading] = useState(true)

  const fetchLayout = useCallback(async () => {
    if (!session?.user?.id) {
      // Use fallback aisles for unauthenticated or loading sessions
      setAisles(FALLBACK_AISLES)
      setLoading(false)
      return
    }

    try {
      const res = await fetch("/api/ai/page-layout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page, cart_items: cartItems, city }),
      })

      if (!res.ok) throw new Error(`${res.status}`)

      const data: AisleLayoutResponse = await res.json()
      if (data.aisles?.length) {
        setAisles(data.aisles)
      } else {
        // ML service returned empty aisles — use fallback
        setAisles(FALLBACK_AISLES)
      }
    } catch (err) {
      console.warn("[DynamicAisles] Layout fetch failed, using fallback:", err)
      // Use static fallback when ML service is unavailable
      setAisles(FALLBACK_AISLES)
    } finally {
      setLoading(false)
    }
  }, [session?.user?.id, page, cartItems, city])

  useEffect(() => {
    fetchLayout()
  }, [fetchLayout])

  if (loading) {
    return (
      <div className="space-y-6">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={`aisle-loading-${i}`} className="block min-w-0 w-full py-4">
            <div className="mb-4 flex items-center gap-2.5 px-1">
              <div className="h-8 w-8 animate-pulse rounded-full bg-[#dbe5dc] dark:bg-white/10" />
              <div className="space-y-2">
                <div className="h-4 w-44 animate-pulse rounded-full bg-[#dbe5dc] dark:bg-white/10" />
                <div className="h-3 w-24 animate-pulse rounded-full bg-[#dbe5dc] dark:bg-white/10" />
              </div>
            </div>
            <div className="flex gap-3.5 overflow-hidden pb-2">
              {Array.from({ length: 5 }).map((_, j) => (
                <div
                  key={`aisle-loading-item-${i}-${j}`}
                  className="h-[260px] w-[180px] shrink-0 animate-pulse rounded-2xl bg-[#dbe5dc] dark:bg-white/10"
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    )
  }

  if (!aisles.length) return null

  return (
    <div className="space-y-2">
      {aisles.map((aisle) => {
        const context = AISLE_CONTEXT_MAP[aisle.id] || "homepage"

        return (
          <DynamicRecommendationCarousel
            key={aisle.id}
            title={aisle.title}
            context={context as "homepage" | "trending" | "reorder" | "new-arrivals" | "combos" | "time-based" | "search-zero" | "frequently_bought_together" | "collaborative" | "product_detail" | "cart" | "stock-this"}
            icon={aisle.icon}
            limit={aisle.products?.length || 10}
          />
        )
      })}
    </div>
  )
}

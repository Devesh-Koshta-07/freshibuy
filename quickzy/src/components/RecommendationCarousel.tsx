"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, ShoppingCart } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";

import { getBlurDataURL, getOptimizedImageUrl } from "@/lib/image";
import { addToCart, increaseQuantity } from "@/redux/cartSlice";
import { AppDispatch, RootState } from "@/redux/store";

interface RecommendedProduct {
  _id: string;
  name: string;
  category?: string;
  price: string;
  unit: string;
  image: string;
  stock?: number;
  discountPercent?: number;
  score?: number;
}

interface Props {
  title: string;
  context: "homepage" | "product_detail" | "cart" | "frequently_bought_together" | "reorder" | "collaborative" | "trending" | "combos" | "new-arrivals" | "time-based" | "search-zero" | "stock-this";
  productId?: string;
  icon?: string;
  limit?: number;
  variant?: "top" | "value" | "basket";
}

const formatPrice = (val: string) => {
  const n = Number(val.replace(/[^\d.-]/g, "").trim());
  if (!Number.isFinite(n)) return val;
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
};

const getNumericPrice = (val: string) => {
  const n = Number(val.replace(/[^\d.-]/g, "").trim());
  return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY;
};

const getEffectivePrice = (product: RecommendedProduct) => {
  const basePrice = getNumericPrice(product.price);
  if (!Number.isFinite(basePrice)) return Number.POSITIVE_INFINITY;

  const discount = product.discountPercent ?? 0;
  return discount > 0 ? Math.round(basePrice * (1 - discount / 100)) : basePrice;
};

const buildUniqueList = (
  primary: RecommendedProduct[],
  fallback: RecommendedProduct[],
  limit: number,
) => {
  const seen = new Set<string>();

  return [...primary, ...fallback].filter((product) => {
    if (seen.has(product._id)) return false;
    seen.add(product._id);
    return true;
  }).slice(0, limit);
};

const recommendationCache = new Map<string, RecommendedProduct[]>();
const recommendationRequestCache = new Map<string, Promise<RecommendedProduct[]>>();

const getRecommendationCacheKey = ({
  context,
  limit,
  productId,
  userId,
}: {
  context: Props["context"];
  limit: number;
  productId?: string;
  userId: string;
}) => [userId, context, productId ?? "all", String(limit)].join("::");

const fetchRecommendationsForKey = async ({
  context,
  limit,
  productId,
  userId,
}: {
  context: Props["context"];
  limit: number;
  productId?: string;
  userId: string;
}) => {
  const cacheKey = getRecommendationCacheKey({ context, limit, productId, userId });
  const cached = recommendationCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const inFlight = recommendationRequestCache.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const request = (async () => {
    try {
      const params = new URLSearchParams({ context, limit: String(limit) });
      if (productId) params.set("productId", productId);

      const res = await fetch(`/api/recommendations?${params}`);
      const data = await res.json();
      const recommendations = Array.isArray(data.recommendations) ? data.recommendations : [];

      recommendationCache.set(cacheKey, recommendations);
      return recommendations;
    } catch {
      return [];
    } finally {
      recommendationRequestCache.delete(cacheKey);
    }
  })();

  recommendationRequestCache.set(cacheKey, request);
  return request;
};

export default function RecommendationCarousel({
  title,
  context,
  productId,
  icon = "AI",
  limit = 12,
  variant = "top",
}: Props) {
  const { data: session } = useSession();
  const dispatch = useDispatch<AppDispatch>();
  const { cartData } = useSelector((state: RootState) => state.cart);
  const [loadedRecommendations, setLoadedRecommendations] = useState<{
    cacheKey: string;
    products: RecommendedProduct[];
  }>({
    cacheKey: "",
    products: [],
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const userId = session?.user?.id;
  const normalizedLimit = Math.max(limit, 12);
  const cacheKey = userId
    ? getRecommendationCacheKey({
        context,
        limit: normalizedLimit,
        productId,
        userId,
      })
    : "";
  const cachedProducts = cacheKey ? recommendationCache.get(cacheKey) ?? null : null;
  const products = useMemo(
    () => cachedProducts ?? (loadedRecommendations.cacheKey === cacheKey ? loadedRecommendations.products : []),
    [cacheKey, cachedProducts, loadedRecommendations.cacheKey, loadedRecommendations.products],
  );
  const isLoading = Boolean(userId && !cachedProducts && loadedRecommendations.cacheKey !== cacheKey);

  useEffect(() => {
    if (!userId || cachedProducts) {
      return;
    }

    let cancelled = false;

    fetchRecommendationsForKey({
      context,
      limit: normalizedLimit,
      productId,
      userId,
    })
      .then((recommendations) => {
        if (cancelled) return;
        setLoadedRecommendations({
          cacheKey,
          products: recommendations,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, cachedProducts, context, normalizedLimit, productId, userId]);

  const displayProducts = useMemo(() => {
    const ranked = [...products].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

    if (variant === "value") {
      const valuePicks = ranked
        .filter((product) => (product.discountPercent ?? 0) > 0 || getEffectivePrice(product) <= 149)
        .sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b) || (b.score ?? 0) - (a.score ?? 0));

      return buildUniqueList(valuePicks, ranked, limit);
    }

    if (variant === "basket") {
      const addOnPicks = ranked
        .filter((product) => {
          const category = (product.category ?? "").toLowerCase();
          return (
            getEffectivePrice(product) <= 199 ||
            /snack|cookie|beverage|juice|spice|condiment|instant|ready|dairy|egg/.test(category)
          );
        })
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || getEffectivePrice(a) - getEffectivePrice(b));

      return buildUniqueList(addOnPicks, ranked, limit);
    }

    return ranked.slice(0, limit);
  }, [limit, products, variant]);

  const scroll = (dir: "left" | "right") => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: dir === "left" ? -320 : 320, behavior: "smooth" });
  };

  const handleAdd = (product: RecommendedProduct) => {
    const stock = product.stock ?? 0;
    if (stock <= 0) return;

    const existing = cartData.find((item) => item._id === product._id);
    const discount = product.discountPercent ?? 0;
    const finalPrice =
      discount > 0 && Number.isFinite(getNumericPrice(product.price))
        ? String(Math.round(getNumericPrice(product.price) * (1 - discount / 100)))
        : product.price;

    if (existing) {
      if (stock && existing.quantity >= stock) return;
      dispatch(increaseQuantity(product._id));
      return;
    }

    dispatch(
      addToCart({
        _id: product._id,
        name: product.name,
        category: product.category || "",
        price: finalPrice,
        originalPrice: product.price,
        discountPercent: discount,
        unit: product.unit,
        image: product.image,
        stock,
        quantity: 1,
      }),
    );
  };

  if (!session?.user?.id || (!isLoading && displayProducts.length === 0)) {
    return null;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
      className="block min-w-0 w-full py-4"
    >
      <div className="mb-4 flex items-center justify-between gap-3 px-1">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-[rgba(245,114,10,0.14)] px-2 text-xs font-bold text-[#FBBF24]">
            {icon}
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-lg font-bold tracking-tight text-white">
              {title}
            </h3>
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-[var(--freshiby-text-soft)]">
              AI suggestions
            </p>
          </div>
        </div>

        <div className="flex gap-1.5">
          <button
            onClick={() => scroll("left")}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/6 text-white/78 transition hover:bg-white/10"
            aria-label={`Scroll ${title} left`}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={() => scroll("right")}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/6 text-white/78 transition hover:bg-white/10"
            aria-label={`Scroll ${title} right`}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex gap-3.5 overflow-x-auto pb-2"
        style={{ scrollSnapType: "x mandatory", scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {isLoading
          ? Array.from({ length: 5 }).map((_, index) => (
              <div
                key={`recommendation-skeleton-${index}`}
                className="h-[260px] w-[180px] flex-shrink-0 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800"
                style={{ scrollSnapAlign: "start" }}
              />
            ))
          : displayProducts.map((product, index) => {
              const inStock = (product.stock ?? 0) > 0;
              const cartItem = cartData.find((entry) => entry._id === product._id);
              const price = getNumericPrice(product.price);
              const discount = product.discountPercent ?? 0;
              const discountActive = discount > 0 && Number.isFinite(price) && price > 0;
              const finalPrice = discountActive ? String(Math.round(price * (1 - discount / 100))) : product.price;

              return (
                <motion.div
                  key={product._id}
                  initial={{ opacity: 0, x: 30 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.04 }}
                  className="group relative w-[180px] flex-shrink-0 overflow-hidden rounded-2xl border border-white/80 bg-white shadow-[0_10px_22px_rgba(0,0,0,0.16)] transition-shadow hover:shadow-[0_18px_36px_rgba(0,0,0,0.22)]"
                  style={{ scrollSnapAlign: "start" }}
                >
                  {discountActive ? (
                    <span className="absolute right-2 top-2 z-10 rounded-full bg-[#F5720A] px-2 py-0.5 text-[9px] font-bold text-white">
                      {Math.round(discount)}% OFF
                    </span>
                  ) : null}

                  <Link href={`/product/${product._id}`}>
                    <div className="relative aspect-square border-b border-black/5 bg-white">
                      <Image
                        src={getOptimizedImageUrl(product.image, 360)}
                        fill
                        alt={product.name}
                        className="object-contain p-4 transition-transform duration-300 group-hover:scale-105"
                        sizes="180px"
                        placeholder="blur"
                        blurDataURL={getBlurDataURL("#eef3ef")}
                      />
                    </div>
                  </Link>

                  <div className="flex flex-col gap-1.5 px-3 pb-3 pt-2.5">
                    {product.category ? (
                      <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#6B7D6B]">
                        {product.category}
                      </span>
                    ) : null}

                    <Link href={`/product/${product._id}`}>
                      <h4 className="line-clamp-2 min-h-[2rem] text-[13px] font-medium leading-tight text-[#142114] transition-colors hover:text-[#16A34A]">
                        {product.name}
                      </h4>
                    </Link>

                    <div className="flex items-baseline gap-1.5">
                      <span className="text-sm font-bold tabular-nums text-[#16A34A]">
                        {"\u20B9"}
                        {formatPrice(finalPrice)}
                      </span>
                      {discountActive ? (
                        <span className="text-[10px] font-medium text-[#6B7D6B] line-through">
                          {"\u20B9"}
                          {formatPrice(product.price)}
                        </span>
                      ) : null}
                    </div>

                    {cartItem ? (
                      <div className="mt-0.5 flex items-center justify-center rounded-full bg-[#22C55E] py-1.5 text-xs font-semibold text-white">
                        In Cart ({cartItem.quantity})
                      </div>
                    ) : (
                      <button
                        disabled={!inStock}
                        onClick={(event) => {
                          event.preventDefault();
                          handleAdd(product);
                        }}
                        className={`mt-0.5 inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-semibold text-white transition ${
                          inStock
                            ? "bg-[#22C55E] hover:bg-[#16A34A] active:scale-95"
                            : "cursor-not-allowed bg-slate-400"
                        }`}
                      >
                        <ShoppingCart className="h-3 w-3" />
                        {inStock ? "Add" : "Out"}
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })}
      </div>
    </motion.div>
  );
}

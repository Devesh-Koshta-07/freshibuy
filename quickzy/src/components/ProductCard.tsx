'use client';

import { useMemo, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Minus, Plus, ShoppingBasket, Sparkles, Star } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";

import type { FreshibyProduct } from "@/features/freshiby/types";
import { getBlurDataURL, getOptimizedImageUrl } from "@/lib/image";
import {
  addToCart,
  decreaseQuantity,
  increaseQuantity,
  type CartItem,
} from "@/redux/cartSlice";
import type { AppDispatch, RootState } from "@/redux/store";
import WishlistButton from "@/components/WishlistButton";

const formatIndianPrice = (value: number) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);

type ProductCardProps = {
  product: FreshibyProduct;
};

export default function ProductCard({ product }: ProductCardProps) {
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();
  const prefetchedRef = useRef(false);

  const cartItem = useSelector((state: RootState) =>
    state.cart.cartData.find((item) => item._id === product._id),
  );

  const inStock = product.stock > 0;
  const isLowStock = inStock && product.stock <= 8;
  const hasDiscount = product.discountPercent > 0 && product.originalPrice > product.price;
  const quantity = cartItem?.quantity ?? 0;

  const displayStore = useMemo(() => {
    if (product.isIndependentSeller && product.storeName) {
      return `Partnered with ${product.storeName}`;
    }

    if (product.isIndependentSeller) {
      return "Independent seller";
    }

    return product.storeName ?? "Marketplace store";
  }, [product.isIndependentSeller, product.storeName]);

  const prefetchProduct = () => {
    if (prefetchedRef.current) return;
    prefetchedRef.current = true;
    router.prefetch(`/product/${product._id}`);
  };

  const handleAdd = () => {
    if (!inStock) return;

    if (quantity >= product.stock) {
      return;
    }

    if (cartItem) {
      dispatch(increaseQuantity(product._id));
      return;
    }

    const nextItem: CartItem = {
      _id: product._id,
      name: product.name,
      category: product.category,
      price: String(product.price),
      originalPrice: String(product.originalPrice),
      discountPercent: product.discountPercent,
      unit: product.unit,
      quantity: 1,
      image: product.image,
      storeId: product.storeId ?? undefined,
      storeName: product.storeName ?? undefined,
      storeLogo: product.storeLogo ?? undefined,
      stock: product.stock,
      createdAt: product.createdAt ?? undefined,
      updatedAt: product.updatedAt ?? undefined,
    };

    dispatch(addToCart(nextItem));
  };

  const handleDecrease = () => {
    dispatch(decreaseQuantity(product._id));
  };

  const handleIncrease = () => {
    if (quantity >= product.stock) return;
    dispatch(increaseQuantity(product._id));
  };

  return (
    <article
      className="group flex h-[20.5rem] flex-col overflow-hidden rounded-[1.8rem] border border-white/70 bg-[linear-gradient(180deg,rgba(255,255,255,0.92)_0%,rgba(248,251,248,0.98)_100%)] shadow-[0_26px_70px_-52px_rgba(7,26,19,0.26)] backdrop-blur transition-transform duration-300 hover:-translate-y-1 hover:shadow-[0_34px_80px_-52px_rgba(7,26,19,0.34)] dark:border-white/10 dark:bg-[linear-gradient(180deg,rgba(13,20,18,0.92)_0%,rgba(8,13,11,0.98)_100%)]"
      onMouseEnter={prefetchProduct}
    >
      <div className="relative overflow-hidden border-b border-black/5 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,1)_0%,rgba(244,248,245,0.96)_48%,rgba(234,242,236,0.98)_100%)] dark:border-white/8 dark:bg-[radial-gradient(circle_at_top_left,rgba(24,35,31,0.98)_0%,rgba(14,20,18,0.98)_50%,rgba(9,14,12,1)_100%)]">
        <div className="absolute left-4 top-4 z-10 flex flex-wrap gap-2">
          {hasDiscount ? (
            <span className="rounded-full border border-emerald-200 bg-white/90 px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-emerald-700 shadow-sm dark:border-emerald-400/15 dark:bg-[#0e1914]/90 dark:text-emerald-200">
              {product.discountPercent}% off
            </span>
          ) : null}
          {isLowStock ? (
            <span className="rounded-full border border-amber-200 bg-white/90 px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-amber-700 shadow-sm dark:border-amber-400/15 dark:bg-[#1a160d]/90 dark:text-amber-200">
              Only {product.stock} left
            </span>
          ) : null}
        </div>

        <Link href={`/product/${product._id}`} className="block">
          <div className="relative aspect-[1.2/1]">
            <Image
              src={getOptimizedImageUrl(product.image, 540)}
              alt={product.name}
              fill
              sizes="(max-width: 768px) 50vw, (max-width: 1400px) 25vw, 280px"
              className="object-contain p-5 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
              placeholder="blur"
              blurDataURL={getBlurDataURL("#edf3ee")}
            />
          </div>
        </Link>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[0.72rem] font-semibold uppercase tracking-[0.18em] text-[#6a816f] dark:text-white/45">
              {product.category}
            </p>
            <Link href={`/product/${product._id}`} className="block">
              <h3 className="mt-2 line-clamp-2 text-[1rem] font-semibold leading-6 tracking-[-0.03em] text-[#12261c] transition-colors duration-200 group-hover:text-[#1f7a47] dark:text-white dark:group-hover:text-emerald-300">
                {product.name}
              </h3>
            </Link>
          </div>

          <div className="rounded-full bg-[#f2f6f3] px-2.5 py-1 text-[0.72rem] font-semibold text-[#375443] dark:bg-white/5 dark:text-white/65">
            {product.unit}
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2 text-[0.78rem] text-[#647a69] dark:text-white/55">
          <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
          <span className="truncate">{displayStore}</span>
        </div>

        {product.rating > 0 ? (
          <div className="mt-3 flex items-center gap-2 text-[0.78rem] font-medium text-[#5f7567] dark:text-white/55">
            <div className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-amber-700 dark:bg-amber-500/10 dark:text-amber-200">
              <Star className="h-3.5 w-3.5 fill-current" />
              {product.rating.toFixed(1)}
            </div>
            <span>{product.reviewCount} reviews</span>
          </div>
        ) : (
          <div className="mt-3 h-7" />
        )}

        <div className="mt-auto pt-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[1.35rem] font-semibold tracking-[-0.04em] text-[#10251b] dark:text-white">
                Rs {formatIndianPrice(product.price)}
              </div>
              {hasDiscount ? (
                <p className="mt-1 text-[0.74rem] font-medium text-[#6c8171] dark:text-white/46">
                  <span className="line-through">Rs {formatIndianPrice(product.originalPrice)}</span>
                  <span className="ml-2 text-emerald-700 dark:text-emerald-300">
                    Save Rs {formatIndianPrice(product.originalPrice - product.price)}
                  </span>
                </p>
              ) : (
                <p className="mt-1 text-[0.74rem] font-medium text-[#6c8171] dark:text-white/46">
                  {inStock ? "Ready for instant add" : "Temporarily unavailable"}
                </p>
              )}
            </div>
          </div>

          <div className="mt-4 flex items-stretch gap-3">
            <div className="min-w-0 flex-1">
              {quantity > 0 ? (
                <div className="flex items-center justify-between rounded-full border border-emerald-200 bg-emerald-50/80 px-2 py-1.5 shadow-sm dark:border-emerald-400/15 dark:bg-emerald-500/10">
                  <button
                    type="button"
                    onClick={handleDecrease}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#163927] shadow-sm transition hover:bg-[#edf4ef] dark:bg-[#0d1511] dark:text-white dark:hover:bg-white/10"
                    aria-label={`Decrease ${product.name}`}
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="min-w-[2.5rem] text-center text-sm font-semibold text-[#163927] dark:text-white">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={handleIncrease}
                    disabled={quantity >= product.stock}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#163927] text-white shadow-sm transition hover:bg-[#215538] disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label={`Increase ${product.name}`}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleAdd}
                  disabled={!inStock}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#163927] px-4 py-3 text-sm font-semibold text-white shadow-[0_18px_30px_-18px_rgba(22,57,39,0.48)] transition hover:bg-[#215538] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none dark:disabled:bg-slate-700 dark:disabled:text-slate-300"
                >
                  <ShoppingBasket className="h-4 w-4" />
                  {inStock ? "Add instantly" : "Out of stock"}
                </button>
              )}
            </div>

            <WishlistButton
              productId={product._id}
              size={18}
              className="h-[3.2rem] w-[3.2rem] shrink-0 rounded-full border border-[#dbe6dc] bg-white/95 shadow-sm hover:bg-white dark:border-white/10 dark:bg-white/[0.06] dark:hover:bg-white/[0.1]"
            />
          </div>
        </div>
      </div>
    </article>
  );
}

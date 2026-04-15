'use client';

import { useDeferredValue, useEffect, useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bolt, Search, Sparkles, Tags, TrendingUp } from "lucide-react";

import { FRESHIBY_DEFAULT_CATEGORY_PAGE_SIZE } from "@/features/freshiby/constants";
import { categoryQueryOptions, homepageQueryOptions } from "@/features/freshiby/api";
import type { FreshibyProduct } from "@/features/freshiby/types";

import CartDrawer from "./CartDrawer";
import CategorySidebar from "./CategorySidebar";
import ProductCard from "./ProductCard";
import ProductGrid from "./ProductGrid";
import ProductGridSkeleton from "./ProductGridSkeleton";

type QuickCommerceDashboardProps = {
  initialCategorySlug: string | null;
};

const filterProducts = (products: FreshibyProduct[], searchTerm: string, sortMode: string) => {
  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filtered = normalizedSearch
    ? products.filter((product) =>
        [product.name, product.category, product.storeName ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(normalizedSearch),
      )
    : products;

  const next = [...filtered];
  switch (sortMode) {
    case "offers":
      next.sort((left, right) => right.discountPercent - left.discountPercent || left.price - right.price);
      break;
    case "price":
      next.sort((left, right) => left.price - right.price || right.discountPercent - left.discountPercent);
      break;
    case "rating":
      next.sort((left, right) => right.rating - left.rating || right.reviewCount - left.reviewCount);
      break;
    default:
      next.sort(
        (left, right) =>
          right.discountPercent - left.discountPercent ||
          right.reviewCount - left.reviewCount ||
          left.price - right.price,
      );
      break;
  }

  return next;
};

function HorizontalProductRail({
  title,
  subtitle,
  products,
}: {
  title: string;
  subtitle: string;
  products: FreshibyProduct[];
}) {
  if (!products.length) return null;

  return (
    <section className="rounded-[2rem] border border-white/65 bg-white/65 p-4 shadow-[0_24px_65px_-48px_rgba(7,26,19,0.24)] backdrop-blur dark:border-white/10 dark:bg-white/5">
      <div>
        <p className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-[#6b8271] dark:text-white/45">
          Fast lane
        </p>
        <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-[#10251b] dark:text-white">{title}</h2>
        <p className="mt-2 text-sm leading-7 text-[#60786a] dark:text-white/55">{subtitle}</p>
      </div>

      <div className="mt-5 flex gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {products.map((product) => (
          <div key={product._id} className="w-[16rem] shrink-0">
            <ProductCard product={product} />
          </div>
        ))}
      </div>
    </section>
  );
}

export default function QuickCommerceDashboard({
  initialCategorySlug,
}: QuickCommerceDashboardProps) {
  const queryClient = useQueryClient();
  const [activeCategorySlug, setActiveCategorySlug] = useState(initialCategorySlug ?? "");
  const [searchValue, setSearchValue] = useState("");
  const [sortMode, setSortMode] = useState<"recommended" | "offers" | "price" | "rating">("recommended");
  const [isPending, startTransition] = useTransition();
  const deferredSearch = useDeferredValue(searchValue);

  const { data: homepageData, isLoading: isHomepageLoading } = useQuery(homepageQueryOptions());
  const categories = useMemo(() => homepageData?.categories ?? [], [homepageData?.categories]);
  const resolvedActiveCategorySlug = activeCategorySlug || categories[0]?.slug || "";

  const {
    data: categoryPage,
    isLoading: isCategoryLoading,
    isFetching: isCategoryFetching,
  } = useQuery({
    ...categoryQueryOptions({
      slug: resolvedActiveCategorySlug,
      limit: FRESHIBY_DEFAULT_CATEGORY_PAGE_SIZE,
    }),
    enabled: Boolean(resolvedActiveCategorySlug),
  });

  const activeCategory =
    categories.find((category) => category.slug === resolvedActiveCategorySlug) ??
    categories[0] ??
    null;

  const visibleProducts = useMemo(
    () => filterProducts(categoryPage?.items ?? [], deferredSearch, sortMode),
    [categoryPage?.items, deferredSearch, sortMode],
  );

  useEffect(() => {
    if (!categories.length) return;

    const prefetchLikelyCategories = () => {
      const currentSlug = resolvedActiveCategorySlug;
      const activeIndex = categories.findIndex((category) => category.slug === currentSlug);
      const likelyCategories = categories.filter((_, index) =>
        activeIndex === -1 ? index < 3 : Math.abs(index - activeIndex) <= 1,
      );

      likelyCategories.forEach((category) => {
        queryClient.prefetchQuery(
          categoryQueryOptions({
            slug: category.slug,
            limit: FRESHIBY_DEFAULT_CATEGORY_PAGE_SIZE,
          }),
        );
      });
    };

    const requestIdle = typeof window !== "undefined" && "requestIdleCallback" in window;
    if (requestIdle) {
      const idleId = window.requestIdleCallback(prefetchLikelyCategories, { timeout: 800 });
      return () => window.cancelIdleCallback(idleId);
    }

    const timeoutId = window.setTimeout(prefetchLikelyCategories, 180);
    return () => window.clearTimeout(timeoutId);
  }, [categories, queryClient, resolvedActiveCategorySlug]);

  const handleCategorySelect = (slug: string) => {
    startTransition(() => {
      setActiveCategorySlug(slug);
    });
  };

  const handleCategoryPrefetch = (slug: string) => {
    queryClient.prefetchQuery(
      categoryQueryOptions({
        slug,
        limit: FRESHIBY_DEFAULT_CATEGORY_PAGE_SIZE,
      }),
    );
  };

  if (isHomepageLoading && !homepageData) {
    return (
      <main className="min-h-screen px-4 pb-24 pt-28 sm:px-6">
        <div className="mx-auto max-w-[92rem] space-y-6">
          <div className="h-48 animate-pulse rounded-[2rem] border border-white/65 bg-white/70" />
          <div className="grid gap-6 xl:grid-cols-[17rem_minmax(0,1fr)]">
            <div className="h-[34rem] animate-pulse rounded-[2rem] border border-white/65 bg-white/70" />
            <ProductGridSkeleton count={12} />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen px-4 pb-24 pt-28 sm:px-6">
      <div className="mx-auto max-w-[92rem] space-y-6">
        <section className="overflow-hidden rounded-[2.6rem] border border-white/70 bg-[linear-gradient(135deg,rgba(14,33,23,0.96)_0%,rgba(18,47,31,0.92)_46%,rgba(10,18,14,0.96)_100%)] px-6 py-7 text-white shadow-[0_34px_90px_-54px_rgba(7,26,19,0.48)] sm:px-8 sm:py-8">
          <div className="grid gap-8 xl:grid-cols-[minmax(0,1.1fr)_24rem]">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-4 py-2 text-[0.72rem] font-semibold uppercase tracking-[0.2em] text-emerald-100/82">
                <Bolt className="h-4 w-4 text-lime-300" />
                Quick commerce mode
              </div>
              <h1 className="mt-5 max-w-3xl text-[2.4rem] font-semibold leading-[0.94] tracking-[-0.05em] sm:text-[3rem]">
                Grocery delivery that feels immediate before the backend even catches up.
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-white/68 sm:text-base">
                FRESHIBY now prefetches likely aisles, keeps category state hot, and syncs the basket in the
                background so every interaction lands with Blinkit-style urgency but a calmer premium surface.
              </p>

              <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-[1.5rem] border border-white/10 bg-white/8 p-4 backdrop-blur">
                  <p className="text-[0.7rem] uppercase tracking-[0.18em] text-white/52">Active stores</p>
                  <p className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
                    {homepageData?.spotlight.activeStoreCount ?? 0}
                  </p>
                </div>
                <div className="rounded-[1.5rem] border border-white/10 bg-white/8 p-4 backdrop-blur">
                  <p className="text-[0.7rem] uppercase tracking-[0.18em] text-white/52">Live offers</p>
                  <p className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
                    {homepageData?.spotlight.liveOfferCount ?? 0}
                  </p>
                </div>
                <div className="rounded-[1.5rem] border border-white/10 bg-white/8 p-4 backdrop-blur">
                  <p className="text-[0.7rem] uppercase tracking-[0.18em] text-white/52">Aisles</p>
                  <p className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
                    {homepageData?.spotlight.categoryCount ?? 0}
                  </p>
                </div>
                <div className="rounded-[1.5rem] border border-white/10 bg-white/8 p-4 backdrop-blur">
                  <p className="text-[0.7rem] uppercase tracking-[0.18em] text-white/52">Avg. offer</p>
                  <p className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
                    {homepageData?.spotlight.averageDiscountPercent ?? 0}%
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-[2rem] border border-white/10 bg-white/8 p-5 backdrop-blur">
              <p className="text-[0.72rem] uppercase tracking-[0.2em] text-white/52">Always-on launchpad</p>
              <div className="mt-4 space-y-3">
                {(homepageData?.offers ?? []).slice(0, 3).map((offer) => (
                  <div
                    key={offer._id}
                    className="flex items-center gap-3 rounded-[1.35rem] border border-white/10 bg-black/10 p-3"
                  >
                    <div className="relative h-16 w-16 overflow-hidden rounded-[1rem] bg-white/90">
                      <Image
                        src={offer.image}
                        alt={offer.name}
                        fill
                        sizes="64px"
                        className="object-contain p-2"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{offer.name}</p>
                      <p className="mt-1 text-xs text-white/56">{offer.storeName ?? offer.category}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <span className="rounded-full bg-lime-300/16 px-2 py-1 text-[0.68rem] font-semibold text-lime-200">
                          {offer.discountPercent}% off
                        </span>
                        <span className="text-sm font-semibold">Rs {offer.priceLabel}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <div className="grid gap-6 xl:grid-cols-[17rem_minmax(0,1fr)]">
          <div className="xl:sticky xl:top-28 xl:self-start">
            <CategorySidebar
              categories={categories}
              activeSlug={resolvedActiveCategorySlug}
              onSelect={handleCategorySelect}
              onPrefetch={handleCategoryPrefetch}
            />
          </div>

          <div className="space-y-6">
            <HorizontalProductRail
              title="Top movers"
              subtitle="Best sellers and high-intent products, already prefetched for a faster first interaction."
              products={homepageData?.featuredProducts ?? []}
            />

            <section className="rounded-[2.2rem] border border-white/70 bg-white/68 p-5 shadow-[0_26px_70px_-50px_rgba(7,26,19,0.24)] backdrop-blur dark:border-white/10 dark:bg-white/5 sm:p-6">
              <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                <div className="max-w-3xl">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#dbe6de] bg-[#eff6f0] px-3 py-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-[#2d5c40] dark:border-white/10 dark:bg-white/5 dark:text-white/65">
                    <TrendingUp className="h-4 w-4" />
                    Active aisle
                  </div>
                  <h2 className="mt-4 text-[2rem] font-semibold tracking-[-0.05em] text-[#10251b] dark:text-white">
                    {activeCategory?.title ?? "Choose an aisle"}
                  </h2>
                  <p className="mt-3 max-w-2xl text-sm leading-7 text-[#5f7869] dark:text-white/55">
                    {activeCategory?.subtitle ??
                      "Pick a category to load products instantly from cache or stream in a skeleton-backed page."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-[#dbe6de] bg-[#f3f7f3] px-3 py-2 text-xs font-semibold text-[#365645] dark:border-white/10 dark:bg-white/5 dark:text-white/60">
                    {activeCategory?.itemCount ?? 0} items
                  </span>
                  <span className="rounded-full border border-[#dbe6de] bg-[#f3f7f3] px-3 py-2 text-xs font-semibold text-[#365645] dark:border-white/10 dark:bg-white/5 dark:text-white/60">
                    ETA {activeCategory?.etaMinutes ?? 18} mins
                  </span>
                  <span className="rounded-full border border-[#dbe6de] bg-[#f3f7f3] px-3 py-2 text-xs font-semibold text-[#365645] dark:border-white/10 dark:bg-white/5 dark:text-white/60">
                    {isCategoryFetching ? "Refreshing" : isPending ? "Switching" : "Ready"}
                  </span>
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                <div className="relative max-w-xl flex-1">
                  <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6d8473] dark:text-white/40" />
                  <input
                    value={searchValue}
                    onChange={(event) => setSearchValue(event.target.value)}
                    placeholder={`Search inside ${activeCategory?.railLabel ?? "this aisle"}`}
                    className="w-full rounded-full border border-[#d9e2db] bg-white/80 py-3 pl-11 pr-4 text-sm text-[#10251b] outline-none transition focus:border-emerald-300 focus:ring-4 focus:ring-emerald-100 dark:border-white/10 dark:bg-white/5 dark:text-white dark:focus:border-emerald-400/20 dark:focus:ring-emerald-400/10"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    { value: "recommended", label: "Recommended", icon: Sparkles },
                    { value: "offers", label: "Offers", icon: Tags },
                    { value: "price", label: "Lowest price", icon: Bolt },
                    { value: "rating", label: "Top rated", icon: TrendingUp },
                  ].map((option) => {
                    const Icon = option.icon;
                    const active = sortMode === option.value;

                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setSortMode(option.value as typeof sortMode)}
                        className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                          active
                            ? "bg-[#163927] text-white shadow-[0_18px_30px_-18px_rgba(22,57,39,0.48)]"
                            : "border border-[#d7e1d8] bg-white/75 text-[#365645] hover:bg-[#f4f7f4] dark:border-white/10 dark:bg-white/5 dark:text-white/65 dark:hover:bg-white/10"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6 rounded-[2rem] border border-[#dce6dd] bg-[linear-gradient(180deg,rgba(255,255,255,0.86)_0%,rgba(249,251,249,0.96)_100%)] p-3 dark:border-white/10 dark:bg-[linear-gradient(180deg,rgba(13,20,18,0.86)_0%,rgba(8,12,10,0.96)_100%)]">
                {categoryPage?.featuredProducts?.length ? (
                  <div className="mb-4 flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {categoryPage.featuredProducts.slice(0, 4).map((product) => (
                      <div
                        key={product._id}
                        className="min-w-[15rem] rounded-[1.35rem] border border-white/70 bg-white/80 px-4 py-3 text-sm shadow-sm dark:border-white/10 dark:bg-white/5"
                      >
                        <p className="truncate font-semibold text-[#10251b] dark:text-white">{product.name}</p>
                        <p className="mt-1 text-xs text-[#68806e] dark:text-white/45">
                          {product.storeName ?? product.category}
                        </p>
                        <div className="mt-3 flex items-center gap-2 text-xs">
                          <span className="rounded-full bg-emerald-50 px-2 py-1 font-semibold text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-200">
                            Rs {product.priceLabel}
                          </span>
                          {product.discountPercent > 0 ? (
                            <span className="rounded-full bg-amber-50 px-2 py-1 font-semibold text-amber-700 dark:bg-amber-400/10 dark:text-amber-200">
                              {product.discountPercent}% off
                            </span>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {isCategoryLoading && !categoryPage ? (
                  <ProductGridSkeleton count={12} />
                ) : (
                  <ProductGrid
                    products={visibleProducts}
                    loading={false}
                    activeScrollKey={resolvedActiveCategorySlug}
                    emptyTitle={
                      deferredSearch
                        ? `No matches in ${activeCategory?.railLabel ?? "this aisle"}`
                        : "This aisle is ready but currently empty."
                    }
                    emptyDescription={
                      deferredSearch
                        ? "Try a shorter search term or switch the sort to recommended."
                        : "New products will appear here automatically as inventory goes live."
                    }
                  />
                )}
              </div>
            </section>

            <HorizontalProductRail
              title="Flash offers"
              subtitle="Discount-led picks already sitting in cache so users can jump lanes without waiting."
              products={homepageData?.offers ?? []}
            />
          </div>
        </div>
      </div>

      <CartDrawer />
    </main>
  );
}

'use client';

import Image from "next/image";
import Link from "next/link";

import { CATEGORY_META } from "@/lib/dashboard/categoryMeta";
import { getBlurDataURL, getOptimizedImageUrl } from "@/lib/image";

export type CategorySidebarEntry = {
  slug: string;
  name: string;
  railLabel: string;
  title: string;
  subtitle: string;
  accent: string;
  accentBg: string;
  itemCount: number;
  previewImage?: string | null;
  etaMinutes?: number;
  hasOffers?: boolean;
};

type CategorySidebarProps = {
  categories: CategorySidebarEntry[];
  activeSlug: string;
  onSelect?: (slug: string) => void;
  onPrefetch?: (slug: string) => void;
  hrefBase?: string;
};

const iconBySlug = new Map(CATEGORY_META.map((category) => [category.slug, category.icon]));

export default function CategorySidebar({
  categories,
  activeSlug,
  onSelect,
  onPrefetch,
  hrefBase = "/dashboard/category",
}: CategorySidebarProps) {
  return (
    <aside className="overflow-hidden rounded-[2rem] border border-[#dfe5de] bg-[linear-gradient(180deg,#ffffff_0%,#f7f8f6_100%)] shadow-[0_24px_60px_-42px_rgba(15,23,20,0.18)] dark:border-white/10 dark:bg-[linear-gradient(180deg,#101915_0%,#0b120f_100%)]">
      <div className="border-b border-[#e6ebe5] px-4 pb-4 pt-5 dark:border-white/8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/68 dark:text-emerald-300/68">
          Browse
        </p>
        <h2 className="mt-2 text-[1.8rem] font-semibold tracking-[-0.05em] text-[#16281f] dark:text-white">
          Categories
        </h2>
      </div>

      <div className="grid max-h-[calc(100svh-11rem)] gap-3 overflow-y-auto px-3 py-4 [scrollbar-color:#a3aaa7_transparent] [scrollbar-width:thin] dark:[scrollbar-color:#5f6c66_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#a3aaa7] dark:[&::-webkit-scrollbar-thumb]:bg-[#5f6c66]">
        {categories.map((category) => {
          const isActive = category.slug === activeSlug;
          const Icon = iconBySlug.get(category.slug) ?? CATEGORY_META[0]?.icon;
          const sharedClassName = `group relative flex flex-col items-center gap-3 rounded-[1.5rem] border px-3 py-4 text-center transition-all duration-200 ${
            isActive
              ? "border-[#d7ded7] bg-[#eef3ed] shadow-[0_18px_36px_-30px_rgba(15,23,20,0.32)] dark:border-white/12 dark:bg-white/10"
              : "border-transparent bg-transparent hover:border-[#e4e8e2] hover:bg-[#f4f6f3] dark:hover:border-white/8 dark:hover:bg-white/5"
          }`;

          const content = (
            <>
              {isActive ? (
                <span className="absolute inset-y-4 left-0 w-1 rounded-r-full bg-[#69b734] dark:bg-emerald-400" />
              ) : null}

              <div className="relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-[1.15rem] border border-[#edf1ec] bg-white shadow-[0_14px_24px_-20px_rgba(0,0,0,0.28)] dark:border-white/8 dark:bg-[#121816]">
                {category.previewImage ? (
                  <Image
                    src={getOptimizedImageUrl(category.previewImage, 128)}
                    alt={category.railLabel}
                    fill
                    sizes="64px"
                    className="object-contain p-2"
                    placeholder="blur"
                    blurDataURL={getBlurDataURL("#edf1ec")}
                  />
                ) : Icon ? (
                  <div className={`grid h-full w-full place-items-center ${category.accentBg}`}>
                    <Icon className={`h-5 w-5 ${category.accent}`} />
                  </div>
                ) : null}
              </div>

              <div className="min-w-0">
                <p className="text-[0.98rem] font-semibold leading-[1.15] tracking-[-0.03em] text-[#213328] dark:text-white">
                  {category.railLabel}
                </p>
                <p className="mt-1 text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-[#7a867d] dark:text-white/46">
                  {category.itemCount > 0 ? `${category.itemCount} items` : "Open aisle"}
                  {category.etaMinutes ? ` | ${category.etaMinutes}m` : ""}
                </p>
              </div>
            </>
          );

          if (onSelect) {
            return (
              <button
                key={category.slug}
                type="button"
                onMouseEnter={() => onPrefetch?.(category.slug)}
                onFocus={() => onPrefetch?.(category.slug)}
                onClick={() => onSelect(category.slug)}
                aria-pressed={isActive}
                className={sharedClassName}
              >
                {content}
              </button>
            );
          }

          return (
            <Link key={category.slug} href={`${hrefBase}/${category.slug}`} className={sharedClassName}>
              {content}
            </Link>
          );
        })}
      </div>
    </aside>
  );
}

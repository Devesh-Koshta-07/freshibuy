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
    <aside className="overflow-hidden rounded-[2rem] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(28,43,28,0.98)_0%,rgba(15,26,15,0.98)_100%)] shadow-[0_24px_60px_-42px_rgba(0,0,0,0.28)] max-lg:max-w-full">
      <div className="border-b border-[var(--freshiby-border)] px-3 pb-3 pt-4 lg:px-4 lg:pb-4 lg:pt-5">
        <p className="text-center text-[10px] font-semibold uppercase tracking-[0.28em] text-[#FBBF24] lg:text-left lg:text-[11px]">
          Browse
        </p>
        <h2 className="mt-1 hidden text-[1.8rem] font-semibold tracking-[-0.05em] text-white lg:block">
          Categories
        </h2>
      </div>

      <div className="flex gap-2 overflow-x-auto px-3 py-3 lg:grid lg:max-h-[calc(100svh-11rem)] lg:gap-3 lg:overflow-x-hidden lg:overflow-y-auto lg:py-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:[scrollbar-width:thin] lg:[scrollbar-color:#F5720A_transparent] lg:[&::-webkit-scrollbar]:w-[3px] lg:[&::-webkit-scrollbar-thumb]:rounded-full lg:[&::-webkit-scrollbar-thumb]:bg-[#F5720A]">
        {categories.map((category) => {
          const isActive = category.slug === activeSlug;
          const Icon = iconBySlug.get(category.slug) ?? CATEGORY_META[0]?.icon;
          const sharedClassName = `group relative flex shrink-0 flex-col items-center gap-2 rounded-[1.2rem] border px-2 py-3 text-center transition-all duration-200 w-[80px] lg:w-full lg:gap-3 lg:rounded-[1.5rem] lg:px-3 lg:py-4 ${
            isActive
              ? "border-[#4ADE80]/30 bg-[linear-gradient(180deg,rgba(36,51,36,0.96)_0%,rgba(22,34,22,0.98)_100%)] shadow-[0_18px_36px_-30px_rgba(0,0,0,0.32)]"
              : "border-transparent bg-transparent hover:border-white/10 hover:bg-white/5"
          }`;

          const content = (
            <>
              {isActive ? (
                <span className="absolute inset-x-4 bottom-0 h-[3px] rounded-t-full bg-[#22C55E] lg:inset-x-auto lg:inset-y-4 lg:bottom-auto lg:left-0 lg:h-auto lg:w-1 lg:rounded-r-full lg:rounded-t-none" />
              ) : null}

              <div className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[0.95rem] border border-white/10 bg-white/6 shadow-[0_14px_24px_-20px_rgba(0,0,0,0.28)] lg:h-16 lg:w-16 lg:rounded-[1.15rem]">
                {category.previewImage ? (
                  <Image
                    src={getOptimizedImageUrl(category.previewImage, 128)}
                    alt={category.railLabel}
                    fill
                    sizes="64px"
                    className="object-contain p-1.5 lg:p-2"
                    placeholder="blur"
                    blurDataURL={getBlurDataURL("#edf1ec")}
                  />
                ) : Icon ? (
                  <div className={`grid h-full w-full place-items-center ${category.accentBg}`}>
                    <Icon className={`h-4 w-4 lg:h-5 lg:w-5 ${category.accent}`} />
                  </div>
                ) : null}
              </div>

              <div className="min-w-0">
                <p className="max-w-[68px] overflow-hidden text-[0.68rem] font-semibold leading-[1.08] tracking-[-0.02em] text-white [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] lg:max-w-none lg:text-[0.98rem] lg:leading-[1.15] lg:tracking-[-0.03em]">
                  {category.railLabel}
                </p>
                <p className="mt-0.5 hidden text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-[var(--freshiby-text-soft)] lg:block">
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

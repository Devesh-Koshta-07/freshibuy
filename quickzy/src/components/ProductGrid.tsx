'use client';

import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { List, type ListImperativeAPI, type RowComponentProps } from "react-window";

import { useCategoryScrollMemory } from "@/features/freshiby/useCategoryScrollMemory";
import type { FreshibyProduct } from "@/features/freshiby/types";

import ProductCard from "./ProductCard";
import ProductGridSkeleton from "./ProductGridSkeleton";

type ProductGridProps = {
  products: FreshibyProduct[];
  loading?: boolean;
  activeScrollKey: string;
  emptyTitle?: string;
  emptyDescription?: string;
};

type ProductGridRowProps = {
  items: FreshibyProduct[];
  columnCount: number;
};

function ProductGridRow({
  index,
  style,
  items,
  columnCount,
  ariaAttributes,
}: RowComponentProps<ProductGridRowProps>) {
  const startIndex = index * columnCount;
  const rowItems = items.slice(startIndex, startIndex + columnCount);

  return (
    <div style={style} {...ariaAttributes}>
      <div
        className="grid gap-4 px-1 py-2"
        style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}
      >
        {rowItems.map((product) => (
          <div key={product._id} style={{ contentVisibility: "auto", containIntrinsicSize: "328px" }}>
            <ProductCard product={product} />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ProductGrid({
  products,
  loading = false,
  activeScrollKey,
  emptyTitle = "No products match this view yet.",
  emptyDescription = "Try another aisle or clear the current search.",
}: ProductGridProps) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<ListImperativeAPI | null>(null);
  const [width, setWidth] = useState(960);
  const [viewportHeight, setViewportHeight] = useState(680);

  useCategoryScrollMemory(activeScrollKey, listRef);

  useEffect(() => {
    const updateViewportHeight = () => {
      setViewportHeight(Math.max(420, Math.min(760, window.innerHeight - 280)));
    };

    updateViewportHeight();

    const observer =
      typeof ResizeObserver === "undefined" || !shellRef.current
        ? null
        : new ResizeObserver((entries) => {
            const entry = entries[0];
            if (entry) {
              setWidth(entry.contentRect.width);
            }
          });

    if (observer && shellRef.current) {
      observer.observe(shellRef.current);
    } else if (shellRef.current) {
      setWidth(shellRef.current.clientWidth);
    }

    window.addEventListener("resize", updateViewportHeight);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateViewportHeight);
    };
  }, []);

  const columnCount = width < 620 ? 2 : width < 980 ? 3 : width < 1320 ? 4 : 5;
  const rowHeight = width < 620 ? 356 : width < 980 ? 374 : 386;
  const rowCount = Math.ceil(products.length / columnCount);
  const listHeight = Math.min(viewportHeight, Math.max(rowHeight + 8, rowCount * rowHeight));

  const rowProps = useMemo(
    () => ({
      items: products,
      columnCount,
    }),
    [columnCount, products],
  );

  if (loading) {
    return <ProductGridSkeleton count={columnCount * 2} />;
  }

  if (!products.length) {
    return (
      <div className="rounded-[1.9rem] border border-dashed border-[#d8e2da] bg-white/60 p-8 text-center backdrop-blur dark:border-white/12 dark:bg-white/5">
        <h3 className="text-lg font-semibold tracking-[-0.03em] text-[#10251b] dark:text-white">{emptyTitle}</h3>
        <p className="mt-2 text-sm leading-7 text-[#617769] dark:text-white/55">{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div ref={shellRef} className="min-h-[28rem]">
      <List
        listRef={listRef}
        rowCount={rowCount}
        rowHeight={rowHeight}
        rowComponent={ProductGridRow}
        rowProps={rowProps}
        overscanCount={2}
        defaultHeight={640}
        style={{ height: listHeight, width: "100%" } as CSSProperties}
        className="rounded-[1.8rem]"
      />
    </div>
  );
}

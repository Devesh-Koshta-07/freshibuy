'use client';

import { useEffect, useRef } from "react";

type ScrollHandle = {
  element: HTMLDivElement | null;
};

export const useCategoryScrollMemory = (
  activeKey: string,
  scrollRef: React.RefObject<ScrollHandle | null>,
) => {
  const scrollMemoryRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const currentElement = scrollRef.current?.element;
    const scrollMemory = scrollMemoryRef.current;

    if (!currentElement) {
      return;
    }

    const nextTop = scrollMemory[activeKey] ?? 0;
    currentElement.scrollTo({ top: nextTop, behavior: "auto" });

    const handleScroll = () => {
      scrollMemory[activeKey] = currentElement.scrollTop;
    };

    currentElement.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      scrollMemory[activeKey] = currentElement.scrollTop;
      currentElement.removeEventListener("scroll", handleScroll);
    };
  }, [activeKey, scrollRef]);
};

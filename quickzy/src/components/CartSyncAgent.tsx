'use client';

import { useOptimisticCartSync } from "@/features/freshiby/useOptimisticCartSync";

export default function CartSyncAgent() {
  useOptimisticCartSync();
  return null;
}

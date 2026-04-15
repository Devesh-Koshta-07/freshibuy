'use client';

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Minus, Plus, ShoppingBasket, X } from "lucide-react";
import { useIsMutating } from "@tanstack/react-query";
import { useDispatch, useSelector } from "react-redux";

import { FRESHIBY_DELIVERY_FEE, FRESHIBY_FREE_DELIVERY_THRESHOLD } from "@/features/freshiby/constants";
import { freshibyKeys } from "@/features/freshiby/queryKeys";
import { decreaseQuantity, increaseQuantity, removeFromCart } from "@/redux/cartSlice";
import type { AppDispatch, RootState } from "@/redux/store";

const parsePrice = (value: string) => {
  const numeric = Number(value.replace(/[^\d.-]/g, "").trim());
  return Number.isFinite(numeric) ? numeric : 0;
};

const money = (value: number) =>
  `Rs ${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value)}`;

export default function CartDrawer() {
  const dispatch = useDispatch<AppDispatch>();
  const cartData = useSelector((state: RootState) => state.cart.cartData);
  const syncingCount = useIsMutating({ mutationKey: freshibyKeys.cartSync() });
  const [open, setOpen] = useState(false);

  const derived = useMemo(() => {
    const storeSubtotals = new Map<string, number>();
    let subtotal = 0;
    let originalSubtotal = 0;

    for (const item of cartData) {
      const price = parsePrice(item.price);
      const originalPrice = parsePrice(item.originalPrice ?? item.price);

      subtotal += price * item.quantity;
      originalSubtotal += originalPrice * item.quantity;

      const storeKey = item.storeId ?? "legacy";
      storeSubtotals.set(storeKey, (storeSubtotals.get(storeKey) ?? 0) + price * item.quantity);
    }

    let deliveryFee = 0;
    for (const storeSubtotal of storeSubtotals.values()) {
      if (storeSubtotal > 0 && storeSubtotal < FRESHIBY_FREE_DELIVERY_THRESHOLD) {
        deliveryFee += FRESHIBY_DELIVERY_FEE;
      }
    }

    return {
      subtotal,
      discount: Math.max(0, originalSubtotal - subtotal),
      deliveryFee,
      total: subtotal + deliveryFee,
      itemCount: cartData.reduce((sum, item) => sum + item.quantity, 0),
    };
  }, [cartData]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-3 rounded-full border border-white/65 bg-[#163927] px-4 py-3 text-sm font-semibold text-white shadow-[0_26px_60px_-30px_rgba(7,26,19,0.52)] backdrop-blur transition hover:-translate-y-0.5 hover:bg-[#1e4b34]"
      >
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/12">
          <ShoppingBasket className="h-4 w-4" />
        </span>
        <span className="hidden sm:inline">Basket</span>
        <span className="rounded-full bg-white/12 px-2.5 py-1 text-xs">{derived.itemCount}</span>
      </button>

      <AnimatePresence>
        {open ? (
          <>
            <motion.button
              type="button"
              className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              aria-label="Close basket drawer"
            />

            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="fixed right-0 top-0 z-[60] flex h-screen w-full max-w-[28rem] flex-col border-l border-white/70 bg-[linear-gradient(180deg,rgba(255,255,255,0.94)_0%,rgba(246,249,246,0.98)_100%)] shadow-[-30px_0_80px_-40px_rgba(0,0,0,0.38)] backdrop-blur-xl dark:border-white/10 dark:bg-[linear-gradient(180deg,rgba(12,18,16,0.96)_0%,rgba(8,12,10,0.98)_100%)]"
            >
              <div className="border-b border-black/5 px-5 py-5 dark:border-white/10">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-[#6c8270] dark:text-white/45">
                      Quick basket
                    </p>
                    <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-[#10251b] dark:text-white">
                      {derived.itemCount} items ready
                    </h2>
                    <p className="mt-2 text-sm text-[#5e7566] dark:text-white/55">
                      {syncingCount ? "Syncing with live stock..." : "Instant updates, background sync."}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/5 text-[#10251b] transition hover:bg-black/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
                    aria-label="Close basket"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-4">
                {cartData.length ? (
                  <div className="space-y-3">
                    {cartData.map((item) => {
                      const canIncrease = typeof item.stock !== "number" || item.quantity < item.stock;

                      return (
                        <div
                          key={item._id}
                          className="rounded-[1.45rem] border border-white/70 bg-white/75 p-3 shadow-[0_18px_40px_-34px_rgba(7,26,19,0.24)] dark:border-white/10 dark:bg-white/5"
                        >
                          <div className="flex gap-3">
                            <div className="relative h-16 w-16 overflow-hidden rounded-[1.1rem] border border-black/5 bg-white dark:border-white/10 dark:bg-white/5">
                              <Image
                                src={item.image}
                                alt={item.name}
                                fill
                                sizes="64px"
                                className="object-contain p-2"
                              />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-[#10251b] dark:text-white">
                                    {item.name}
                                  </p>
                                  <p className="mt-1 truncate text-[0.78rem] text-[#68806e] dark:text-white/45">
                                    {item.category}
                                    {item.storeName ? ` | ${item.storeName}` : ""}
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => dispatch(removeFromCart(item._id))}
                                  className="text-xs font-semibold uppercase tracking-[0.18em] text-[#6f8674] transition hover:text-red-600 dark:text-white/45 dark:hover:text-red-300"
                                >
                                  Remove
                                </button>
                              </div>

                              <div className="mt-3 flex items-center justify-between gap-3">
                                <div>
                                  <p className="text-sm font-semibold text-[#10251b] dark:text-white">
                                    {money(parsePrice(item.price))}
                                  </p>
                                  {item.originalPrice && item.originalPrice !== item.price ? (
                                    <p className="text-[0.72rem] text-[#6f8674] line-through dark:text-white/35">
                                      {money(parsePrice(item.originalPrice))}
                                    </p>
                                  ) : null}
                                </div>

                                <div className="flex items-center rounded-full border border-black/5 bg-[#f4f8f5] px-1 py-1 dark:border-white/10 dark:bg-white/5">
                                  <button
                                    type="button"
                                    onClick={() => dispatch(decreaseQuantity(item._id))}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#10251b] shadow-sm dark:bg-[#0f1713] dark:text-white"
                                    aria-label={`Decrease ${item.name}`}
                                  >
                                    <Minus className="h-4 w-4" />
                                  </button>
                                  <span className="min-w-[2.3rem] text-center text-sm font-semibold text-[#10251b] dark:text-white">
                                    {item.quantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => dispatch(increaseQuantity(item._id))}
                                    disabled={!canIncrease}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#163927] text-white shadow-sm disabled:opacity-50"
                                    aria-label={`Increase ${item.name}`}
                                  >
                                    <Plus className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-[1.6rem] border border-dashed border-[#d7e1d8] bg-white/65 p-8 text-center dark:border-white/12 dark:bg-white/5">
                    <h3 className="text-lg font-semibold tracking-[-0.03em] text-[#10251b] dark:text-white">
                      Your basket is empty
                    </h3>
                    <p className="mt-2 text-sm leading-7 text-[#61786a] dark:text-white/55">
                      Add a few essentials and they will appear here instantly.
                    </p>
                  </div>
                )}
              </div>

              <div className="border-t border-black/5 px-5 py-5 dark:border-white/10">
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between text-[#5d7566] dark:text-white/60">
                    <span>Subtotal</span>
                    <span className="font-semibold text-[#10251b] dark:text-white">{money(derived.subtotal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[#5d7566] dark:text-white/60">
                    <span>Delivery</span>
                    <span className="font-semibold text-[#10251b] dark:text-white">{money(derived.deliveryFee)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[#5d7566] dark:text-white/60">
                    <span>Discount</span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                      -{money(derived.discount)}
                    </span>
                  </div>
                </div>

                <div className="mt-4 rounded-[1.4rem] border border-white/70 bg-white/80 px-4 py-4 dark:border-white/10 dark:bg-white/5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-[#10251b] dark:text-white">Total</span>
                    <span className="text-lg font-semibold tracking-[-0.04em] text-[#10251b] dark:text-white">
                      {money(derived.total)}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[#6a8170] dark:text-white/45">
                    Free delivery unlocks at {money(FRESHIBY_FREE_DELIVERY_THRESHOLD)} per store.
                  </p>
                </div>

                <div className="mt-4 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="inline-flex flex-1 items-center justify-center rounded-full border border-[#d7e1d8] px-4 py-3 text-sm font-semibold text-[#163927] transition hover:bg-white/70 dark:border-white/12 dark:text-white dark:hover:bg-white/10"
                  >
                    Keep shopping
                  </button>
                  <Link
                    href="/user/cart"
                    className="inline-flex flex-1 items-center justify-center rounded-full bg-[#163927] px-4 py-3 text-sm font-semibold text-white shadow-[0_18px_30px_-18px_rgba(22,57,39,0.48)] transition hover:bg-[#1e4b34]"
                    onClick={() => setOpen(false)}
                  >
                    View full cart
                  </Link>
                </div>
              </div>
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>
    </>
  );
}

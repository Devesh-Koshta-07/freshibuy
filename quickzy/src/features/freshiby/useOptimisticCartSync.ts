'use client';

import { useEffect, useMemo, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";

import { FRESHIBY_CART_SYNC_DEBOUNCE_MS } from "./constants";
import { syncFreshibyCart } from "./api";
import { freshibyKeys } from "./queryKeys";
import type { FreshibyCartMutationItem, FreshibyCartSyncResponse } from "./types";

import { setCartData, type CartItem } from "@/redux/cartSlice";
import type { AppDispatch, RootState } from "@/redux/store";

const EMPTY_CART_RESPONSE: FreshibyCartSyncResponse = {
  items: [],
  summary: {
    uniqueItems: 0,
    totalQuantity: 0,
    subtotal: 0,
    originalSubtotal: 0,
    discount: 0,
    deliveryFee: 0,
    total: 0,
    storeCount: 0,
    remainingForFreeDelivery: 0,
  },
  issues: [],
  syncedAt: new Date(0).toISOString(),
};

const toMutationItems = (items: CartItem[]): FreshibyCartMutationItem[] =>
  items
    .map((item) => ({
      productId: item._id,
      quantity: Math.max(0, Math.floor(item.quantity)),
    }))
    .filter((item) => item.productId && item.quantity > 0);

const serializeCartState = (items: Array<{ productId: string; quantity: number }>) =>
  JSON.stringify(items.map((item) => [item.productId, item.quantity]));

const toReduxCart = (response: FreshibyCartSyncResponse): CartItem[] =>
  response.items.map((item) => ({
    _id: item.productId,
    name: item.name,
    category: item.category,
    price: String(item.price),
    originalPrice: String(item.originalPrice),
    discountPercent: item.discountPercent,
    unit: item.unit,
    quantity: item.quantity,
    image: item.image,
    storeId: item.storeId ?? undefined,
    storeName: item.storeName ?? undefined,
    stock: item.stock,
  }));

export const useOptimisticCartSync = () => {
  const dispatch = useDispatch<AppDispatch>();
  const queryClient = useQueryClient();
  const cartData = useSelector((state: RootState) => state.cart.cartData);

  const mutationItems = useMemo(() => toMutationItems(cartData), [cartData]);
  const cartSignature = useMemo(() => serializeCartState(mutationItems), [mutationItems]);
  const syncedSignatureRef = useRef("");
  const latestCartSignatureRef = useRef(cartSignature);

  useEffect(() => {
    latestCartSignatureRef.current = cartSignature;
  }, [cartSignature]);

  const mutation = useMutation({
    mutationKey: freshibyKeys.cartSync(),
    mutationFn: syncFreshibyCart,
    onSuccess: (response, variables) => {
      queryClient.setQueryData(freshibyKeys.cartPreview(), response);

      const requestSignature = serializeCartState(variables);
      if (latestCartSignatureRef.current !== requestSignature) {
        return;
      }

      const normalizedCart = toReduxCart(response);
      const normalizedSignature = serializeCartState(
        normalizedCart.map((item) => ({
          productId: item._id,
          quantity: item.quantity,
        })),
      );

      syncedSignatureRef.current = normalizedSignature;

      if (normalizedSignature !== cartSignature) {
        dispatch(setCartData(normalizedCart));
      }

      if (response.issues.length) {
        const lines = Array.from(new Set(response.issues.map((issue) => issue.message))).slice(0, 2);
        toast(lines.join(" "), {
          icon: "!",
          style: {
            borderRadius: "1rem",
            border: "1px solid rgba(245, 158, 11, 0.18)",
            background: "rgba(20, 20, 20, 0.94)",
            color: "#f8fafc",
          },
        });
      }
    },
    onError: () => {
      toast.error("Cart sync paused. Your basket is still saved locally.", {
        style: {
          borderRadius: "1rem",
          border: "1px solid rgba(248, 113, 113, 0.16)",
          background: "rgba(20, 20, 20, 0.94)",
          color: "#f8fafc",
        },
      });
    },
  });

  useEffect(() => {
    if (!mutationItems.length) {
      syncedSignatureRef.current = "";
      queryClient.setQueryData(freshibyKeys.cartPreview(), EMPTY_CART_RESPONSE);
      return;
    }

    if (mutation.isPending) {
      return;
    }

    if (cartSignature === syncedSignatureRef.current) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      mutation.mutate(mutationItems);
    }, FRESHIBY_CART_SYNC_DEBOUNCE_MS);

    return () => window.clearTimeout(timeoutId);
  }, [cartSignature, mutation, mutation.isPending, mutationItems, queryClient]);
};

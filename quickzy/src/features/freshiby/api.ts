import { queryOptions } from "@tanstack/react-query";

import {
  FRESHIBY_CATEGORY_SUMMARY_TTL_MS,
  FRESHIBY_CATEGORY_TTL_MS,
  FRESHIBY_DEFAULT_CATEGORY_PAGE_SIZE,
  FRESHIBY_HOMEPAGE_TTL_MS,
} from "./constants";
import { freshibyKeys } from "./queryKeys";
import type {
  FreshibyCartMutationItem,
  FreshibyCartSyncResponse,
  FreshibyCategoryPage,
  FreshibyHomepageData,
} from "./types";

const fetchJson = async <T>(input: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const fallback = `${response.status} ${response.statusText}`.trim();
    try {
      const payload = (await response.json()) as { message?: string };
      throw new Error(payload.message || fallback);
    } catch {
      throw new Error(fallback);
    }
  }

  return (await response.json()) as T;
};

export const getFreshibyHomepageData = async () =>
  fetchJson<FreshibyHomepageData>("/api/homepageData");

export const getFreshibyCategoryPage = async ({
  slug,
  limit = FRESHIBY_DEFAULT_CATEGORY_PAGE_SIZE,
  cursor = null,
}: {
  slug: string;
  limit?: number;
  cursor?: string | null;
}) => {
  const searchParams = new URLSearchParams({
    limit: String(limit),
  });

  if (cursor) {
    searchParams.set("cursor", cursor);
  }

  return fetchJson<FreshibyCategoryPage>(`/api/category/${slug}?${searchParams.toString()}`);
};

export const syncFreshibyCart = async (items: FreshibyCartMutationItem[]) =>
  fetchJson<FreshibyCartSyncResponse>("/api/cart", {
    method: "POST",
    body: JSON.stringify({ items }),
  });

export const homepageQueryOptions = () =>
  queryOptions({
    queryKey: freshibyKeys.homepage(),
    queryFn: getFreshibyHomepageData,
    staleTime: FRESHIBY_HOMEPAGE_TTL_MS,
    gcTime: FRESHIBY_CATEGORY_SUMMARY_TTL_MS,
    refetchOnWindowFocus: true,
  });

export const categoryQueryOptions = ({
  slug,
  limit = FRESHIBY_DEFAULT_CATEGORY_PAGE_SIZE,
  cursor = null,
}: {
  slug: string;
  limit?: number;
  cursor?: string | null;
}) =>
  queryOptions({
    queryKey: freshibyKeys.category(slug, limit, cursor),
    queryFn: () => getFreshibyCategoryPage({ slug, limit, cursor }),
    staleTime: FRESHIBY_CATEGORY_TTL_MS,
    gcTime: FRESHIBY_CATEGORY_SUMMARY_TTL_MS,
    refetchOnWindowFocus: true,
  });

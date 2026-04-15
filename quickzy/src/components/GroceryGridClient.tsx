'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { Loader2 } from 'lucide-react'

import GroceryItemCard from './GroceryItemCard'

type GroceryItem = {
  _id: string
  name: string
  category: string
  price: string
  unit: string
  image: string
  storeId?: string
  storeName?: string
  storeLogo?: string
  stock?: number
  discountPercent?: number
  createdAt?: string
  updatedAt?: string
}

type StoreItem = {
  _id: string
  name: string
  logo: string | undefined
}

export default function GroceryGridClient({
  initialItems,
  initialCursor,
  pageSize = 24,
}: {
  initialItems: GroceryItem[]
  initialCursor: string | null
  pageSize?: number
}) {
  const [items, setItems] = useState<GroceryItem[]>(initialItems)
  const [cursor, setCursor] = useState<string | null>(initialCursor)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const inFlightRef = useRef(false)
  const didMountRef = useRef(false)

  const [stores, setStores] = useState<StoreItem[]>([])
  const [storeId, setStoreId] = useState<string>('')
  const [storesLoading, setStoresLoading] = useState(false)

  const storeOptions = useMemo(() => [{ _id: '', name: 'All stores' }, ...stores], [stores])

  useEffect(() => {
    setStoresLoading(true)
    fetch('/api/user/stores', { credentials: 'include' })
      .then((res) => res.json())
      .then((payload: unknown) => {
        const rawItems =
          payload &&
          typeof payload === 'object' &&
          'items' in payload &&
          Array.isArray((payload as { items?: unknown }).items)
            ? ((payload as { items?: unknown }).items as unknown[])
            : []

        setStores(
          rawItems
            .map((value) => {
              const entry = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
              const id = entry._id ? String(entry._id) : ''
              const name = typeof entry.name === 'string' ? entry.name : String(entry.name ?? '')
              const logo = typeof entry.logo === 'string' && entry.logo.trim() ? entry.logo.trim() : undefined
              return { _id: id, name, logo }
            })
            .filter((x): x is StoreItem => Boolean(x._id && x.name)),
        )
      })
      .catch(() => setStores([]))
      .finally(() => setStoresLoading(false))
  }, [])

  const fetchGroceries = useCallback(
    async ({ nextCursor }: { nextCursor?: string | null }) => {
      const params = new URLSearchParams()
      params.set('limit', String(pageSize))
      if (nextCursor) params.set('cursor', nextCursor)
      if (storeId) params.set('storeId', storeId)

      const response = await fetch(`/api/user/groceries?${params.toString()}`, {
        credentials: 'include',
        cache: 'no-store',
      })
      const payload = (await response.json().catch(() => null)) as
        | { items?: GroceryItem[]; nextCursor?: string | null; message?: string }
        | null

      if (!response.ok) {
        const message = payload?.message?.trim() || `Failed to load groceries (${response.status}).`
        throw new Error(message)
      }

      const nextItems = Array.isArray(payload?.items) ? payload!.items! : []
      const next = typeof payload?.nextCursor === 'string' ? payload!.nextCursor! : null
      return { nextItems, nextCursor: next }
    },
    [pageSize, storeId],
  )

  const loadMore = useCallback(async () => {
    if (!cursor) return
    if (inFlightRef.current) return

    inFlightRef.current = true
    setError(null)
    try {
      const { nextItems, nextCursor } = await fetchGroceries({ nextCursor: cursor })
      startTransition(() => {
        setItems((prev) => {
          if (!nextItems.length) return prev
          const existing = new Set(prev.map((x) => x._id))
          const deduped = nextItems.filter((x) => !existing.has(x._id))
          return deduped.length ? [...prev, ...deduped] : prev
        })
        setCursor(nextCursor)
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load groceries.')
    } finally {
      inFlightRef.current = false
    }
  }, [cursor, fetchGroceries])

  const loadFirstPage = useCallback(async () => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    setError(null)
    try {
      const { nextItems, nextCursor } = await fetchGroceries({ nextCursor: null })
      startTransition(() => {
        setItems(nextItems)
        setCursor(nextCursor)
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load groceries.')
      startTransition(() => {
        setItems([])
        setCursor(null)
      })
    } finally {
      inFlightRef.current = false
    }
  }, [fetchGroceries, startTransition])

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true
      return
    }
    void loadFirstPage()
  }, [loadFirstPage, storeId])

  // Prefetch the next page when the user scrolls near the end.
  useEffect(() => {
    const sentinel = document.getElementById('qz-grocery-sentinel')
    if (!sentinel) return
    if (!cursor) return

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry?.isIntersecting) return
        void loadMore()
      },
      { rootMargin: '600px 0px' },
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [cursor, loadMore])

  return (
    <>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700/85 dark:text-emerald-300/85">
            Filter
          </span>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
            disabled={storesLoading}
            className="h-11 rounded-2xl border border-emerald-100 bg-white/80 px-4 text-sm font-semibold text-emerald-800 shadow-sm backdrop-blur outline-none transition hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-emerald-200 dark:hover:bg-white/10"
          >
            {storeOptions.map((s) => (
              <option key={s._id || 'all'} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4">
        {items.map((item) => (
          <GroceryItemCard key={item._id} item={item} />
        ))}
      </div>

      <div className="mt-8 flex flex-col items-center gap-3">
        <div id="qz-grocery-sentinel" className="h-1 w-full" />

        {error ? <p className="text-sm font-semibold text-red-600">{error}</p> : null}

        {cursor ? (
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={isPending}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-green-700 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading...
              </>
            ) : (
              'Load more'
            )}
          </button>
        ) : (
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-green-700/80">
            You&apos;re all caught up
          </p>
        )}
      </div>
    </>
  )
}




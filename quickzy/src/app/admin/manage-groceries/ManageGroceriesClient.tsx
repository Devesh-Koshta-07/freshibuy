'use client'

import React, { useDeferredValue, useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Edit3, Eye, EyeOff, Loader2, Percent, PlusCircle, Search, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'

import PaginationControls from '@/components/admin/PaginationControls'
import { PRODUCT_HIGHLIGHT_OPTIONS } from '@/lib/marketplace/constants'

type PlainGrocery = {
  _id: string
  name: string
  category: string
  price: string
  unit: string
  image: string
  imageUrls?: string[]
  description?: string
  productHighlights?: string[]
  isIndependentSeller?: boolean
  stock: number
  discountPercent: number
  isActive: boolean
  createdAtLabel: string
  createdAtMs: number
}

const QZ_EASE: readonly [number, number, number, number] = [0.22, 1, 0.36, 1]
const GROCERIES_PAGE_SIZE = 20

const safeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const formatPriceINR = (value: string) => {
  const normalized = safeText(value).replace(/[^\d.-]/g, '')
  const numeric = Number(normalized)

  if (!Number.isFinite(numeric)) {
    return safeText(value) ? `\u20B9${safeText(value)}` : '\u2014'
  }

  return `\u20B9${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(numeric)}`
}

export default function ManageGroceriesClient({
  groceries,
  errorMessage,
}: {
  groceries: PlainGrocery[]
  errorMessage: string | null
}) {
  const [items, setItems] = useState<PlainGrocery[]>(groceries)
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [currentPage, setCurrentPage] = useState(1)
  const [editing, setEditing] = useState<PlainGrocery | null>(null)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase()
    if (!q) return items
    return items.filter((x) => {
      const hay = `${x.name} ${x.category} ${x.unit} ${x.price}`.toLowerCase()
      return hay.includes(q)
    })
  }, [deferredQuery, items])

  const totalPages = Math.max(1, Math.ceil(filtered.length / GROCERIES_PAGE_SIZE))

  React.useEffect(() => {
    setCurrentPage(1)
  }, [deferredQuery])

  React.useEffect(() => {
    setCurrentPage((prev) => Math.min(prev, totalPages))
  }, [totalPages])

  const paginated = useMemo(() => {
    const start = (currentPage - 1) * GROCERIES_PAGE_SIZE
    return filtered.slice(start, start + GROCERIES_PAGE_SIZE)
  }, [currentPage, filtered])

  const closeEditor = () => setEditing(null)

  const handleSave = async () => {
    if (!editing) return
    if (saving) return

    const name = safeText(editing.name)
    const category = safeText(editing.category)
    const unit = safeText(editing.unit)
    const price = safeText(editing.price)

    if (!name || !category || !unit || !price) {
      toast.error('Please fill name, category, unit, and price.')
      return
    }

    const stock = Math.max(0, Math.floor(Number(editing.stock)))
    const discountPercent = Math.min(90, Math.max(0, Number(editing.discountPercent)))

    setSaving(true)
    try {
      const response = await fetch(`/api/admin/groceries/${encodeURIComponent(editing._id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          category,
          unit,
          price,
          description: safeText(editing.description),
          productHighlights: Array.isArray(editing.productHighlights) ? editing.productHighlights : [],
          stock,
          discountPercent,
          isActive: Boolean(editing.isActive),
        }),
      })

      const payload = (await response.json().catch(() => null)) as (Partial<PlainGrocery> & { message?: string }) | null
      if (!response.ok) {
        const message = payload?.message?.trim() || `Failed to update (${response.status}).`
        throw new Error(message)
      }

      toast.success('Updated grocery.')
      setItems((prev) =>
        prev.map((x) => (x._id === editing._id ? ({ ...x, ...(payload as PlainGrocery) } as PlainGrocery) : x)),
      )
      closeEditor()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update grocery.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!id || deletingId) return
    const ok = window.confirm('Delete this grocery item? This cannot be undone.')
    if (!ok) return

    setDeletingId(id)
    try {
      const response = await fetch(`/api/admin/groceries/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      })

      const payload = (await response.json().catch(() => null)) as { message?: string } | null
      if (!response.ok) {
        const message = payload?.message?.trim() || `Failed to delete (${response.status}).`
        throw new Error(message)
      }

      toast.success('Deleted.')
      setItems((prev) => prev.filter((x) => x._id !== id))
      if (editing?._id === id) closeEditor()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete grocery.')
    } finally {
      setDeletingId(null)
    }
  }

  const toggleActive = async (item: PlainGrocery) => {
    if (saving) return
    setSaving(true)
    const next = !item.isActive
    try {
      const response = await fetch(`/api/admin/groceries/${encodeURIComponent(item._id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: next }),
      })

      const payload = (await response.json().catch(() => null)) as (Partial<PlainGrocery> & { message?: string }) | null
      if (!response.ok) {
        const message = payload?.message?.trim() || `Failed to update (${response.status}).`
        throw new Error(message)
      }

      setItems((prev) =>
        prev.map((x) => (x._id === item._id ? ({ ...x, ...(payload as PlainGrocery) } as PlainGrocery) : x)),
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update.')
    } finally {
      setSaving(false)
    }
  }

  const glassPanel =
    'rounded-[1.9rem] border border-white/35 bg-white/55 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-7'
  const inputClass =
    'h-11 w-full rounded-2xl border border-white/55 bg-white/60 pl-11 pr-4 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur placeholder:text-[#6b8176] focus:outline-none focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45'

  const toggleHighlight = (label: string) => {
    if (!editing) return

    setEditing({
      ...editing,
      productHighlights: (editing.productHighlights ?? []).includes(label)
        ? (editing.productHighlights ?? []).filter((value) => value !== label)
        : [...(editing.productHighlights ?? []), label],
    })
  }

  return (
    <div className="mx-auto max-w-6xl">
      <header className="max-w-3xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
          FRESHIBY Store Console
        </p>
        <h1 className="mt-2 text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] text-[#052614] dark:text-white sm:text-[2.85rem]">
          Approved Catalog
        </h1>
        <p className="mt-3 text-sm leading-7 text-[#335044] dark:text-white/60">
          Only moderator-approved products appear here. Adjust stock, pricing, and visibility after approval.
        </p>
      </header>

      <section className={`mt-8 ${glassPanel}`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b8176] dark:text-white/45" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, category, unit, price..."
              className={inputClass}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full border border-emerald-200 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-800 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
              {filtered.length} results
            </span>
            <Link
              href="/admin/listings"
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-4 text-xs font-semibold text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] transition hover:-translate-y-0.5 hover:shadow-[0_28px_52px_-28px_rgba(16,185,129,0.62)]"
            >
              <PlusCircle className="h-4 w-4" />
              Submit listing
            </Link>
          </div>
        </div>

        {errorMessage ? (
          <div className="mt-6 rounded-[1.65rem] border border-red-200 bg-red-500/10 p-4 text-sm font-semibold text-red-800 shadow-sm backdrop-blur dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200">
            {errorMessage}
          </div>
        ) : null}

        {filtered.length ? (
          <div className="mt-7 overflow-x-auto">
            <PaginationControls
              currentPage={currentPage}
              pageSize={GROCERIES_PAGE_SIZE}
              totalItems={filtered.length}
              itemLabel="items"
              onPageChange={setCurrentPage}
              className="mb-4"
            />
            <div className="min-w-[980px] overflow-hidden rounded-3xl border border-white/55 bg-white/60 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
              <div className="grid grid-cols-[1.2fr_0.9fr_0.7fr_0.6fr_0.5fr_0.7fr_0.8fr] gap-3 border-b border-black/5 px-5 py-4 text-xs font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:border-white/10 dark:text-white/45">
                <span>Item</span>
                <span>Category</span>
                <span className="text-right">Price</span>
                <span className="text-right">Stock</span>
                <span className="text-right">Disc.</span>
                <span>Status</span>
                <span className="text-right">Actions</span>
              </div>

              <ul className="divide-y divide-black/5 dark:divide-white/10">
                {paginated.map((item) => (
                  <li
                    key={item._id}
                    className="grid grid-cols-[1.2fr_0.9fr_0.7fr_0.6fr_0.5fr_0.7fr_0.8fr] items-center gap-3 px-5 py-4"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="relative h-12 w-12 overflow-hidden rounded-2xl border border-black/5 bg-white shadow-sm dark:border-white/10 dark:bg-white/5">
                        {item.image ? (
                          <Image src={item.image} alt={item.name} fill className="object-contain p-2" sizes="48px" />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#052614] dark:text-white">{item.name}</p>
                        {item.isIndependentSeller ? (
                          <span className="mt-1 inline-flex items-center rounded-full border border-indigo-200 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800 shadow-sm dark:border-indigo-400/20 dark:text-indigo-200">
                            Independent Seller
                          </span>
                        ) : null}
                        <p className="truncate text-xs font-semibold text-[#6b8176] dark:text-white/45">
                          {item.unit} - {item.createdAtLabel}
                        </p>
                        {Array.isArray(item.imageUrls) && item.imageUrls.length > 0 ? (
                          <p className="mt-1 text-[11px] font-semibold text-[#6b8176] dark:text-white/45">
                            {item.imageUrls.length + 1} photos
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <p className="truncate text-sm font-semibold text-[#335044] dark:text-white/60">{item.category}</p>
                    <p className="text-right text-sm font-semibold text-emerald-700 dark:text-emerald-300">{formatPriceINR(item.price)}</p>
                    <p className="text-right text-sm font-semibold text-[#335044] dark:text-white/60">{item.stock}</p>
                    <p className="text-right text-sm font-semibold text-[#335044] dark:text-white/60">
                      {item.discountPercent ? (
                        <span className="inline-flex items-center justify-end gap-1">
                          <Percent className="h-4 w-4" /> {item.discountPercent}
                        </span>
                      ) : (
                        '—'
                      )}
                    </p>

                    <button
                      type="button"
                      onClick={() => void toggleActive(item)}
                      className={[
                        'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition',
                        item.isActive
                          ? 'border-emerald-200 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-200'
                          : 'border-white/55 bg-white/60 text-[#335044] hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white/55 dark:hover:bg-emerald-400/10',
                      ].join(' ')}
                      title="Toggle visibility"
                    >
                      {item.isActive ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                      {item.isActive ? 'Live' : 'Hidden'}
                    </button>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing(item)}
                        className="inline-flex items-center gap-2 rounded-full border border-white/55 bg-white/60 px-3 py-2 text-xs font-semibold text-[#0c2c1b] shadow-sm transition hover:-translate-y-0.5 hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10"
                      >
                        <Edit3 className="h-4 w-4" />
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDelete(item._id)}
                        disabled={deletingId === item._id}
                        className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-800 shadow-sm transition hover:-translate-y-0.5 hover:bg-red-500/15 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200 dark:hover:bg-red-500/15"
                      >
                        {deletingId === item._id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <PaginationControls
              currentPage={currentPage}
              pageSize={GROCERIES_PAGE_SIZE}
              totalItems={filtered.length}
              itemLabel="items"
              onPageChange={setCurrentPage}
              className="mt-4"
            />
          </div>
        ) : (
          <div className="mt-7 rounded-[1.65rem] border border-white/55 bg-white/60 p-10 text-center shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600 dark:text-emerald-300" />
            <h2 className="mt-4 text-lg font-extrabold tracking-[-0.02em] text-[#052614] dark:text-white">No groceries found</h2>
            <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
              Try a different search or add a new item.
            </p>
            <Link
              href="/admin/listings"
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-5 py-3 text-sm font-semibold text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] transition hover:-translate-y-0.5 hover:shadow-[0_28px_52px_-28px_rgba(16,185,129,0.62)]"
            >
              <PlusCircle className="h-5 w-5" />
              Submit Listing
            </Link>
          </div>
        )}
      </section>

      <AnimatePresence>
        {editing ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[999] overflow-y-auto bg-black/55 p-4 backdrop-blur-sm"
            onClick={closeEditor}
          >
            <motion.div
              initial={{ y: 18, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 18, opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.25, ease: QZ_EASE }}
              className="my-6 flex max-h-[calc(100vh-2rem)] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-white/35 bg-white/70 shadow-[0_30px_90px_-55px_rgba(0,0,0,0.75)] backdrop-blur-2xl dark:border-white/10 dark:bg-[#0b1110]/85"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="border-b border-black/5 px-6 py-5 dark:border-white/10">
                <h3 className="text-lg font-extrabold tracking-[-0.02em] text-[#052614] dark:text-white">Edit grocery</h3>
                <p className="mt-1 text-sm text-[#335044] dark:text-white/60">Update pricing, stock, and visibility.</p>
              </div>

              <div className="freshiby-luxe-scroll flex-1 space-y-4 overflow-y-auto px-6 py-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">Name</label>
                    <input
                      value={editing.name}
                      onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                      className="mt-2 w-full rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none placeholder:text-[#6b8176] focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">Category</label>
                    <input
                      value={editing.category}
                      onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                      className="mt-2 w-full rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none placeholder:text-[#6b8176] focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">Unit</label>
                    <input
                      value={editing.unit}
                      onChange={(e) => setEditing({ ...editing, unit: e.target.value })}
                      className="mt-2 w-full rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none placeholder:text-[#6b8176] focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">Price ({'\u20B9'})</label>
                    <input
                      value={editing.price}
                      onChange={(e) => setEditing({ ...editing, price: e.target.value })}
                      className="mt-2 w-full rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none placeholder:text-[#6b8176] focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">Stock</label>
                    <input
                      type="number"
                      min={0}
                      value={editing.stock}
                      onChange={(e) => setEditing({ ...editing, stock: Number(e.target.value) })}
                      className="mt-2 w-full rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none placeholder:text-[#6b8176] focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">Discount %</label>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={editing.discountPercent}
                      onChange={(e) => setEditing({ ...editing, discountPercent: Number(e.target.value) })}
                      className="mt-2 w-full rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none placeholder:text-[#6b8176] focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">Description</label>
                  <textarea
                    value={editing.description ?? ''}
                    onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                    className="mt-2 min-h-[120px] w-full rounded-2xl border border-white/55 bg-white/60 px-4 py-3 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none placeholder:text-[#6b8176] focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">Product page highlights</label>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {PRODUCT_HIGHLIGHT_OPTIONS.map((label) => {
                      const active = (editing.productHighlights ?? []).includes(label)
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => toggleHighlight(label)}
                          className={[
                            'flex items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition',
                            active
                              ? 'border-emerald-300 bg-emerald-500/10 text-emerald-900 shadow-sm dark:border-emerald-400/30 dark:text-emerald-100'
                              : 'border-white/55 bg-white/50 text-[#335044] hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white/70 dark:hover:bg-emerald-400/10',
                          ].join(' ')}
                        >
                          <span>{label}</span>
                          <span
                            className={`h-5 w-5 rounded-full border ${active ? 'border-emerald-500 bg-emerald-500' : 'border-white/30 bg-transparent'}`}
                          />
                        </button>
                      )
                    })}
                  </div>
                </div>

                <label className="flex items-center gap-3 rounded-2xl border border-white/55 bg-white/50 px-4 py-3 text-sm font-semibold text-[#335044] shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-white/70">
                  <input
                    type="checkbox"
                    checked={editing.isActive}
                    onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                    className="h-4 w-4 rounded border-white/55 text-emerald-600 focus:ring-emerald-500"
                  />
                  Visible in customer app
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-black/5 bg-white/60 px-6 py-5 dark:border-white/10 dark:bg-white/5">
                <button
                  type="button"
                  onClick={closeEditor}
                  className="rounded-full border border-white/55 bg-white/60 px-5 py-2.5 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white/80 dark:hover:bg-emerald-400/10"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-green-500 px-6 py-2.5 text-sm font-semibold text-white shadow-[0_18px_36px_-18px_rgba(16,185,129,0.55)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Save changes
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}






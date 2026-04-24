'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import { CheckCircle2, Clock3, Edit3, FileText, Loader2, Upload, X } from 'lucide-react'
import toast from 'react-hot-toast'

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

const CATEGORIES = [
  'Fruits & Vegetables',
  'Dairy & Eggs',
  'Rice, Flour & Grains',
  'Snacks & Cookies',
  'Spices & Condiments',
  'Beverages & Juices',
  'Personal Care',
  'Household Essentials',
  'Instant & Ready-to-Eat',
  'Baby & Pet Care',
]

const UNITS = ['kg', 'g', 'L', 'ml', 'pack', 'piece', 'dozen', 'box', 'bundle'] as const

const TAG_OPTIONS = [
  'Organic', 'Imported', 'Local Farm', 'Premium', 'Sugar-Free',
  'Gluten-Free', 'Vegan', 'No Preservatives', 'Handmade', 'Limited Edition',
] as const

type ListingStatus = 'pending' | 'approved' | 'rejected' | 'revision'

type ListingItem = {
  _id: string
  productName: string
  category: string
  price: number
  requestedQuantity?: number
  unit: string
  status: ListingStatus
  reviewNotes?: string
  rejectionReason?: string
  submittedAt: string
  reviewedAt?: string
  demandRequest?: string
}

export default function ListingsPage() {
  return (
    <Suspense fallback={null}>
      <ListingsPageContent />
    </Suspense>
  )
}

function ListingsPageContent() {
  const searchParams = useSearchParams()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({
    productName: '',
    description: '',
    category: '',
    price: '',
    quantity: '1',
    unit: 'kg',
    packDescription: '',
    brandName: '',
    shelfLife: '',
    tags: [] as string[],
    highlights: '',
    fssaiLicense: '',
    demandRequestId: '',
  })
  const [images, setImages] = useState<string[]>([])
  const [imageUploading, setImageUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [history, setHistory] = useState<ListingItem[]>([])
  const [loadingHistory, setLoadingHistory] = useState(true)

  const source = searchParams.get('source')

  useEffect(() => {
    const demandRequestId = searchParams.get('demandRequestId')
    const productName = searchParams.get('productName')
    const category = searchParams.get('category')
    const description = searchParams.get('description')

    if (!demandRequestId && !productName && !category && !description) {
      return
    }

    setForm((current) => ({
      ...current,
      demandRequestId: demandRequestId ?? current.demandRequestId,
      productName: productName ?? current.productName,
      category: category ?? current.category,
      description: description ?? current.description,
    }))
  }, [searchParams])

  const loadHistory = async () => {
    setLoadingHistory(true)
    try {
      const res = await fetch('/api/listing-request/submit', {
        credentials: 'include',
        cache: 'no-store',
      })
      const data = await res.json()
      if (res.ok) {
        setHistory(data.items || [])
      }
    } catch {
      toast.error('Failed to load listing history')
    } finally {
      setLoadingHistory(false)
    }
  }

  useEffect(() => {
    void loadHistory()
  }, [])

  const statusCounts = useMemo(
    () => ({
      pending: history.filter((item) => item.status === 'pending').length,
      approved: history.filter((item) => item.status === 'approved').length,
      revision: history.filter((item) => item.status === 'revision').length,
      rejected: history.filter((item) => item.status === 'rejected').length,
    }),
    [history],
  )

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files?.length) return

    setImageUploading(true)
    try {
      for (const file of Array.from(files).slice(0, 4 - images.length)) {
        const formData = new FormData()
        formData.append('file', file)

        const res = await fetch('/api/upload/image', {
          method: 'POST',
          body: formData,
        })
        const data = await res.json()
        if (data.url) {
          setImages((prev) => [...prev, data.url])
        } else {
          toast.error(data.error || 'Failed to upload image')
        }
      }
    } catch {
      toast.error('Image upload failed')
    } finally {
      setImageUploading(false)
    }
  }

  const resetForm = () => {
    setEditingId(null)
    setForm({
      productName: '',
      description: '',
      category: '',
      price: '',
      quantity: '1',
      unit: 'kg',
      packDescription: '',
      brandName: '',
      shelfLife: '',
      tags: [],
      highlights: '',
      fssaiLicense: '',
      demandRequestId: '',
    })
    setImages([])
  }

  const handleEdit = (item: ListingItem) => {
    setEditingId(item._id)
    setForm({
      productName: item.productName,
      description: '',
      category: item.category,
      price: String(item.price),
      quantity: String(item.requestedQuantity ?? 1),
      unit: item.unit,
      packDescription: '',
      brandName: '',
      shelfLife: '',
      tags: [],
      highlights: '',
      fssaiLicense: '',
      demandRequestId: item.demandRequest ?? '',
    })
    setImages([])
    window.scrollTo({ top: 0, behavior: 'smooth' })
    toast.success('Form pre-filled. Make your changes and resubmit.')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    if (!form.productName || !form.category || !form.price || !form.quantity) {
      toast.error('Please fill all required fields.')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/listing-request/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          ...form,
          price: Number(form.price),
          quantity: Number(form.quantity || 1),
          images,
          demandRequestId: form.demandRequestId || undefined,
          editingId: editingId || undefined,
          tags: form.tags.length ? form.tags : undefined,
          highlights: form.highlights || undefined,
          packDescription: form.packDescription || undefined,
          brandName: form.brandName || undefined,
          shelfLife: form.shelfLife || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Submission failed')

      toast.success('Listing submitted for review')
      setSubmitted(true)
      resetForm()
      void loadHistory()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to submit listing')
    } finally {
      setSubmitting(false)
    }
  }

  const statusStyles: Record<ListingStatus, string> = {
    pending: 'bg-amber-500/10 text-amber-700 dark:text-amber-200',
    approved: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-200',
    revision: 'bg-blue-500/10 text-blue-700 dark:text-blue-200',
    rejected: 'bg-red-500/10 text-red-700 dark:text-red-200',
  }

  return (
    <div className="space-y-8">
      <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
          APPROVAL-FIRST LISTINGS
        </p>
        <h1 className="mt-2 text-4xl font-extrabold tracking-[-0.045em] text-[#052614] dark:text-white">
          Submit products for review.
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#335044] dark:text-white/60">
          Direct publishing has been turned off. Every new product must move through moderator or super admin review
          before it can appear in your live catalog.
        </p>
      </motion.header>

      {source === 'approval-only' && (
        <div className={`${cardClass} border-amber-200/60 bg-amber-50/40 dark:border-amber-400/15 dark:bg-amber-500/5`}>
          <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
            The old direct add-product flow has been retired. Use this review queue instead.
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-4">
        {[
          { label: 'Pending', value: statusCounts.pending, tone: 'amber' },
          { label: 'Approved', value: statusCounts.approved, tone: 'emerald' },
          { label: 'Needs Revision', value: statusCounts.revision, tone: 'blue' },
          { label: 'Rejected', value: statusCounts.rejected, tone: 'red' },
        ].map((card) => (
          <div key={card.label} className={cardClass}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6b8176] dark:text-white/45">
              {card.label}
            </p>
            <p className="mt-3 text-3xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {submitted && (
        <div className={`${cardClass} border-emerald-200/60 bg-emerald-50/40 dark:border-emerald-400/15 dark:bg-emerald-500/5`}>
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
              Listing submitted. It now needs moderator or super admin approval before going live.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <motion.form
          onSubmit={handleSubmit}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className={`${cardClass} space-y-5`}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                Listing request form
              </h2>
              <p className="mt-1 text-sm text-[#335044] dark:text-white/55">
                {form.demandRequestId
                  ? 'This form is pre-filled from a live demand signal.'
                  : 'You can submit your own listing idea or start from a demand signal.'}
              </p>
            </div>
            {form.demandRequestId ? (
              <span className="rounded-full bg-orange-500/10 px-3 py-1.5 text-xs font-semibold text-orange-700 dark:text-orange-200">
                Linked to demand
              </span>
            ) : null}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
              Product name *
            </label>
            <input
              required
              value={form.productName}
              onChange={(e) => setForm((current) => ({ ...current, productName: e.target.value }))}
              placeholder="e.g. Farm Fresh Paneer 200g"
              className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                Category *
              </label>
              <select
                required
                value={form.category}
                onChange={(e) => setForm((current) => ({ ...current, category: e.target.value }))}
                className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] dark:border-white/10 dark:bg-white/5 dark:text-white"
              >
                <option value="">Select...</option>
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                Price (₹) *
              </label>
              <input
                type="number"
                required
                min={1}
                value={form.price}
                onChange={(e) => setForm((current) => ({ ...current, price: e.target.value }))}
                placeholder="e.g. 120"
                className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] dark:border-white/10 dark:bg-white/5 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                Initial quantity *
              </label>
              <input
                type="number"
                required
                min={1}
                value={form.quantity}
                onChange={(e) => setForm((current) => ({ ...current, quantity: e.target.value }))}
                placeholder="e.g. 24"
                className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] dark:border-white/10 dark:bg-white/5 dark:text-white"
              />
            </div>
            <div className="rounded-[1.3rem] border border-white/30 bg-white/45 px-4 py-3 text-sm leading-6 text-[#335044] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/55">
              This quantity moves into the approved listing as starting stock, so moderator approval and your live
              catalog stay aligned.
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
              Unit *
            </label>
            <select
              value={form.unit}
              onChange={(e) => setForm((current) => ({ ...current, unit: e.target.value }))}
              className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] dark:border-white/10 dark:bg-white/5 dark:text-white"
            >
              {UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </div>

          {/* Pack Description */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
              Pack Description
            </label>
            <input
              value={form.packDescription}
              onChange={(e) => setForm((current) => ({ ...current, packDescription: e.target.value }))}
              placeholder="e.g. Pack of 6, 250ml × 6, Family Pack (500g)"
              className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white"
            />
          </div>

          {/* Brand + Shelf Life */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                Brand Name
              </label>
              <input
                value={form.brandName}
                onChange={(e) => setForm((current) => ({ ...current, brandName: e.target.value }))}
                placeholder="e.g. Amul, Mother Dairy"
                className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
                Shelf Life
              </label>
              <input
                value={form.shelfLife}
                onChange={(e) => setForm((current) => ({ ...current, shelfLife: e.target.value }))}
                placeholder="e.g. 7 days, 6 months, 1 year"
                className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white"
              />
            </div>
          </div>

          {/* Tags */}
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
              Product Tags
            </label>
            <div className="flex flex-wrap gap-2">
              {TAG_OPTIONS.map((tag) => (
                <button
                  type="button"
                  key={tag}
                  onClick={() => setForm((current) => ({
                    ...current,
                    tags: current.tags.includes(tag)
                      ? current.tags.filter((t) => t !== tag)
                      : [...current.tags, tag],
                  }))}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                    form.tags.includes(tag)
                      ? 'bg-emerald-500/20 text-emerald-700 ring-1 ring-emerald-500/40 dark:text-emerald-200'
                      : 'bg-white/40 text-[#6b8176] hover:bg-white/60 dark:bg-white/5 dark:text-white/35 dark:hover:bg-white/10'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
              Description
            </label>
            <textarea
              value={form.description}
              onChange={(e) => setForm((current) => ({ ...current, description: e.target.value }))}
              placeholder="Ingredients, brand, demand context, or why this should be stocked."
              rows={3}
              className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white"
            />
          </div>

          {/* Highlights */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
              Key Highlights
            </label>
            <input
              value={form.highlights}
              onChange={(e) => setForm((current) => ({ ...current, highlights: e.target.value }))}
              placeholder="e.g. Farm fresh, No preservatives, Hand-picked"
              className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white"
            />
          </div>

          {/* FSSAI */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
              FSSAI License Number
            </label>
            <input
              value={form.fssaiLicense}
              onChange={(e) => setForm((current) => ({ ...current, fssaiLicense: e.target.value }))}
              placeholder="e.g. 10020031000123"
              className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm text-[#052614] placeholder:text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-[#6b8176] dark:text-white/45">
              Product Images (max 4)
            </label>
            <div className="flex flex-wrap gap-3">
              {images.map((url, index) => (
                <div key={index} className="group relative h-24 w-24 rounded-xl border border-white/20 bg-white/40 dark:border-white/10 dark:bg-white/5">
                  <img src={url} alt="" className="h-full w-full rounded-xl object-cover" />
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((_, currentIndex) => currentIndex !== index))}
                    className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-red-500 text-white opacity-0 transition group-hover:opacity-100"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}

              {images.length < 4 && (
                <label className="flex h-24 w-24 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-white/30 text-[#6b8176] transition hover:border-emerald-400 hover:text-emerald-600 dark:border-white/10 dark:text-white/30">
                  {imageUploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <Upload className="h-6 w-6" />}
                  <input type="file" accept="image/*" multiple className="hidden" onChange={handleImageUpload} />
                </label>
              )}
            </div>
          </div>

          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="w-full rounded-2xl border border-white/20 bg-white/10 py-3 text-sm font-semibold text-white/60 transition hover:bg-white/15"
            >
              Cancel Edit
            </button>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 py-3.5 text-sm font-semibold text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] transition hover:-translate-y-0.5 disabled:opacity-60"
          >
            {submitting ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : 'Submit for review'}
          </button>
        </motion.form>

        <section className={`${cardClass} space-y-5`}>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 shadow-[0_8px_24px_-8px_rgba(16,185,129,0.4)]">
              <FileText className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
                Submission history
              </h2>
              <p className="text-sm text-[#335044] dark:text-white/55">
                See what is pending, what needs revision, and what has already been approved.
              </p>
            </div>
          </div>

          {loadingHistory ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
            </div>
          ) : history.length === 0 ? (
            <div className="rounded-[1.5rem] border border-dashed border-white/30 bg-white/30 p-8 text-center text-sm text-[#335044] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/45">
              No listing submissions yet.
            </div>
          ) : (
            <div className="space-y-3">
              {history.map((item) => (
                <div key={item._id} className="rounded-[1.4rem] border border-white/30 bg-white/45 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] ${statusStyles[item.status]}`}>
                          {item.status}
                        </span>
                        {item.demandRequest ? (
                          <span className="rounded-full bg-orange-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-orange-700 dark:text-orange-200">
                            demand-linked
                          </span>
                        ) : null}
                      </div>
                      <h3 className="mt-3 text-base font-bold tracking-[-0.02em] text-[#052614] dark:text-white">
                        {item.productName}
                      </h3>
                      <p className="mt-1 text-sm text-[#335044] dark:text-white/55">
                        {item.category} • ₹{item.price} / {item.unit}
                      </p>
                      {item.requestedQuantity ? (
                        <p className="mt-1 text-xs font-semibold uppercase tracking-[0.16em] text-[#6b8176] dark:text-white/40">
                          Requested stock: {item.requestedQuantity}
                        </p>
                      ) : null}
                    </div>
                    <div className="inline-flex items-center gap-2 text-xs text-[#6b8176] dark:text-white/40">
                      <Clock3 className="h-3.5 w-3.5" />
                      {new Date(item.submittedAt).toLocaleString('en-IN')}
                    </div>
                  </div>

                  {item.reviewNotes || item.rejectionReason ? (
                    <div className="mt-3 rounded-2xl border border-white/25 bg-white/45 p-3 text-sm text-[#335044] dark:border-white/10 dark:bg-black/15 dark:text-white/55">
                      {item.rejectionReason || item.reviewNotes}
                    </div>
                  ) : null}

                  {item.status === 'revision' && (
                    <button
                      type="button"
                      onClick={() => handleEdit(item)}
                      className="mt-3 inline-flex items-center gap-2 rounded-xl bg-blue-500/15 px-4 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-500/25 dark:text-blue-200"
                    >
                      <Edit3 className="h-4 w-4" />
                      Edit & Resubmit
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

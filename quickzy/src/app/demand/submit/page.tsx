'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  Camera,
  ChevronDown,
  Loader2,
  MapPin,
  Send,
  Sparkles,
  Tag,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useSession } from 'next-auth/react'
import Nav from '@/components/Nav'

const cardClass =
  'relative overflow-hidden rounded-[1.75rem] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(28,43,28,0.96)_0%,rgba(15,26,15,0.98)_100%)] p-6 shadow-[0_24px_70px_-56px_rgba(0,0,0,0.45)] backdrop-blur-2xl'

const CATEGORIES = [
  'Fruits & Vegetables',
  'Dairy & Eggs',
  'Meat & Seafood',
  'Bakery & Bread',
  'Beverages',
  'Snacks & Chips',
  'Rice, Atta & Dal',
  'Oil & Ghee',
  'Masala & Spices',
  'Noodles & Pasta',
  'Canned & Packaged',
  'Personal Care',
  'Cleaning & Household',
  'Baby & Kids',
  'Pet Supplies',
  'Frozen Foods',
  'Other',
] as const

const PRICE_RANGES = [
  { label: 'Under ₹50', min: 0, max: 50 },
  { label: '₹50–₹100', min: 50, max: 100 },
  { label: '₹100–₹200', min: 100, max: 200 },
  { label: '₹200–₹500', min: 200, max: 500 },
  { label: '₹500+', min: 500, max: 10000 },
] as const

export default function DemandSubmitPage() {
  const router = useRouter()
  const [submitting, setSubmitting] = useState(false)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [detectedCity, setDetectedCity] = useState('')
  
  const { data: session } = useSession()
  const navUser = session?.user ? { 
    ...session.user, 
    _id: session.user.id,
    role: session.user.role as any /* eslint-disable-line @typescript-eslint/no-explicit-any */
  } : null

  const [form, setForm] = useState({
    productName: '',
    category: '',
    description: '',
    priceRangeMin: 0,
    priceRangeMax: 200,
    photo: null as File | null,
  })

  // GPS auto-detect city
  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&format=json`,
            )
            const data = await res.json()
            const city =
              data?.address?.city ||
              data?.address?.town ||
              data?.address?.state_district ||
              ''
            if (city) setDetectedCity(city)
          } catch {
            /* ignore geocode errors */
          }
        },
        () => {
          /* user denied location, leave blank */
        },
      )
    }
  }, [])

  const updateField = useCallback(
    <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
      setForm((prev) => ({ ...prev, [key]: value }))
    },
    [],
  )

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Photo must be under 5MB')
      return
    }
    updateField('photo', file)
    setPhotoPreview(URL.createObjectURL(file))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!form.productName.trim()) {
      toast.error('Product name is required')
      return
    }
    if (!form.category) {
      toast.error('Please select a category')
      return
    }

    setSubmitting(true)
    try {
      // Upload photo first if provided
      let photoUrl = ''
      if (form.photo) {
        const formData = new FormData()
        formData.append('file', form.photo)
        const uploadRes = await fetch('/api/upload', {
          method: 'POST',
          credentials: 'include',
          body: formData,
        })
        const uploadText = await uploadRes.text()
        let uploadData: Record<string, unknown> = {}
        try { uploadData = JSON.parse(uploadText) } catch { /* not JSON */ }
        if (uploadRes.ok && uploadData.url) {
          photoUrl = String(uploadData.url)
        }
      }

      const body = {
        productName: form.productName.trim(),
        category: form.category,
        description: form.description.trim(),
        priceRangeMin: form.priceRangeMin,
        priceRangeMax: form.priceRangeMax,
        city: detectedCity || 'Unknown',
        ...(photoUrl ? { photo: photoUrl } : {}),
      }

      const res = await fetch('/api/demand/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      })

      const text = await res.text()
      let data: Record<string, unknown> = {}
      try { data = JSON.parse(text) } catch {
        throw new Error('Server returned an invalid response. Please try again.')
      }
      if (!res.ok) throw new Error(String(data.message || 'Failed to submit'))

      toast.success('Demand request submitted! 🎉')

      // Navigate to the new request detail page
      const reqData = data.request as Record<string, unknown> | undefined
      if (reqData?._id || data._id) {
        router.push(`/demand/${reqData?._id || data._id}`)
      } else {
        router.push('/demand')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Submission failed')
    } finally {
      setSubmitting(false)
    }
  }

  const selectedRange = PRICE_RANGES.find(
    (r) => r.min === form.priceRangeMin && r.max === form.priceRangeMax,
  )

  return (
    <>
      <Nav user={navUser} />
      <div className="freshiby-luxe-page min-h-screen px-4 pb-20 pt-24 sm:px-6">
        <div className="mx-auto max-w-2xl space-y-8">
        {/* Header */}
        <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          <Link
            href="/demand"
            className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/6 px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-white shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Demand Feed
          </Link>

          <div className="mt-6 flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-[0_18px_40px_-20px_rgba(139,92,246,0.5)]">
              <Sparkles className="h-7 w-7 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-white sm:text-4xl">
                Request a Product
              </h1>
              <p className="mt-1 text-sm text-[var(--freshiby-text-muted)]">
                Can&apos;t find what you want? Let sellers know!
              </p>
            </div>
          </div>
        </motion.header>

        {/* Rate limit info */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.1 }}
          className="rounded-2xl border border-amber-500/20 bg-amber-500/8 px-4 py-3 text-xs text-amber-200/80"
        >
          <p className="flex items-center gap-2">
            <Tag className="h-3.5 w-3.5" />
            You can submit up to <span className="font-bold text-amber-300">5 requests per day</span>
            . Each earns <span className="font-bold text-emerald-300">+5 credits</span>.
          </p>
        </motion.div>

        {/* Form */}
        <motion.form
          onSubmit={handleSubmit}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className={`${cardClass} space-y-6`}
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 0% 0%, rgba(139,92,246,0.12), transparent 50%), radial-gradient(circle at 100% 100%, rgba(34,197,94,0.08), transparent 50%)',
            }}
          />

          <div className="relative space-y-6">
            {/* Product Name */}
            <div>
              <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.22em] text-white/45">
                Product Name *
              </label>
              <input
                type="text"
                placeholder="e.g. Organic Brown Rice 5kg"
                value={form.productName}
                onChange={(e) => updateField('productName', e.target.value)}
                maxLength={100}
                required
                className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5 text-sm font-semibold text-white placeholder-white/25 outline-none transition focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20"
              />
              <p className="mt-1.5 text-right text-[10px] text-white/25">
                {form.productName.length}/100
              </p>
            </div>

            {/* Category */}
            <div>
              <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.22em] text-white/45">
                Category *
              </label>
              <div className="relative">
                <select
                  value={form.category}
                  onChange={(e) => updateField('category', e.target.value)}
                  required
                  className="w-full appearance-none rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5 pr-10 text-sm font-semibold text-white outline-none transition focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option value="" className="bg-[#0b1110]">
                    Select a category
                  </option>
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat} className="bg-[#0b1110]">
                      {cat}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.22em] text-white/45">
                Description (optional)
              </label>
              <textarea
                placeholder="Describe what you're looking for—brand preference, size, organic, etc."
                value={form.description}
                onChange={(e) => updateField('description', e.target.value)}
                maxLength={500}
                rows={3}
                className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-white/25 outline-none transition focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20"
              />
              <p className="mt-1 text-right text-[10px] text-white/25">
                {form.description.length}/500
              </p>
            </div>

            {/* Price Range */}
            <div>
              <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.22em] text-white/45">
                Expected Price Range
              </label>
              <div className="flex flex-wrap gap-2">
                {PRICE_RANGES.map((r) => (
                  <button
                    key={r.label}
                    type="button"
                    onClick={() => {
                      updateField('priceRangeMin', r.min)
                      updateField('priceRangeMax', r.max)
                    }}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      selectedRange === r
                        ? 'bg-emerald-500 text-white shadow-[0_12px_28px_-14px_rgba(34,197,94,0.5)]'
                        : 'border border-white/10 bg-white/5 text-white/50 hover:bg-white/10 hover:text-white/70'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Location */}
            <div>
              <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.22em] text-white/45">
                Your Location
              </label>
              <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                <MapPin className="h-4 w-4 text-emerald-400" />
                <span className="text-sm font-semibold text-white">
                  {detectedCity || 'Detecting location...'}
                </span>
                {!detectedCity && (
                  <Loader2 className="h-4 w-4 animate-spin text-white/30" />
                )}
              </div>
            </div>

            {/* Photo Upload */}
            <div>
              <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.22em] text-white/45">
                Reference Photo (optional)
              </label>
              <label className="group flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/15 bg-white/[0.02] px-4 py-8 transition hover:border-emerald-500/30 hover:bg-white/[0.04]">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Preview"
                    className="h-28 w-28 rounded-2xl object-cover shadow-lg"
                  />
                ) : (
                  <>
                    <Camera className="h-8 w-8 text-white/20 transition group-hover:text-emerald-400/60" />
                    <p className="mt-2 text-xs font-semibold text-white/30">
                      Click or drag to upload (max 5MB)
                    </p>
                  </>
                )}
              </label>
            </div>

            {/* Submit */}
            <motion.button
              type="submit"
              disabled={submitting}
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-600 px-6 py-4 text-sm font-bold text-white shadow-[0_18px_40px_-20px_rgba(139,92,246,0.5)] transition hover:-translate-y-0.5 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <>
                  <Send className="h-5 w-5" />
                  Submit Demand Request
                </>
              )}
            </motion.button>
          </div>
        </motion.form>
      </div>
    </div>
    </>
  )
}

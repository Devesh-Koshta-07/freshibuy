'use client'

import { Image as ImageIcon, IndianRupee, Package, PlusCircle, Upload, X } from 'lucide-react'
import { type ChangeEvent, type FormEvent, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import axios from 'axios'
import toast from 'react-hot-toast'

import { PRODUCT_HIGHLIGHT_OPTIONS } from '@/lib/marketplace/constants'

const CATEGORY_OPTIONS = [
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
] as const

const QUANTITY_SUGGESTIONS: Record<string, string[]> = {
  'Fruits & Vegetables': ['250 g', '500 g', '1 kg'],
  'Dairy & Eggs': ['200 ml', '500 ml', '1 L', '6 pcs'],
  'Rice, Flour & Grains': ['1 kg', '5 kg', '10 kg'],
  'Snacks & Cookies': ['Pack of 2', 'Pack of 6', '250 g'],
  'Spices & Condiments': ['50 g', '100 g', '250 g'],
  'Beverages & Juices': ['250 ml', '750 ml', '1 L'],
  'Personal Care': ['1 piece', 'Pack of 3', 'Pack of 6'],
  'Household Essentials': ['500 ml', '1 L', 'Pack of 3'],
  'Instant & Ready-to-Eat': ['70 g', '140 g', 'Pack of 4'],
  'Baby & Pet Care': ['400 g', '1 kg', 'Pack of 12'],
}

const MAX_IMAGES = 6

export default function AddGroceryPage() {
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [unit, setUnit] = useState('')
  const [price, setPrice] = useState('')
  const [stock, setStock] = useState('0')
  const [discountPercent, setDiscountPercent] = useState('0')
  const [description, setDescription] = useState('')
  const [productHighlights, setProductHighlights] = useState<string[]>([])
  const [imageFiles, setImageFiles] = useState<File[]>([])
  const [previewUrls, setPreviewUrls] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [seeding, setSeeding] = useState(false)

  useEffect(() => {
    const urls = imageFiles.map((file) => URL.createObjectURL(file))
    setPreviewUrls(urls)

    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [imageFiles])

  const quantitySuggestions = useMemo(() => {
    if (category && QUANTITY_SUGGESTIONS[category]) return QUANTITY_SUGGESTIONS[category]
    return ['200 ml', '500 g', '1 kg', 'Pack of 6']
  }, [category])

  const handleImageUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).filter((file) => file.size > 0)
    if (!files.length) return

    const merged = [...imageFiles, ...files].slice(0, MAX_IMAGES)
    if (files.length + imageFiles.length > MAX_IMAGES) {
      toast.error(`Only ${MAX_IMAGES} images are allowed for one product.`)
    }
    setImageFiles(merged)
    event.target.value = ''
  }

  const removeImage = (index: number) => {
    setImageFiles((current) => current.filter((_, imageIndex) => imageIndex !== index))
  }

  const toggleHighlight = (label: string) => {
    setProductHighlights((current) =>
      current.includes(label) ? current.filter((value) => value !== label) : [...current, label],
    )
  }

  const resetForm = () => {
    setName('')
    setCategory('')
    setUnit('')
    setPrice('')
    setStock('0')
    setDiscountPercent('0')
    setDescription('')
    setProductHighlights([])
    setImageFiles([])
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()

    if (!name || !category || !unit || !price || imageFiles.length < 1) {
      toast.error('Please fill the required fields and add at least one image.')
      return
    }

    setLoading(true)
    try {
      const formData = new FormData()
      formData.append('name', name)
      formData.append('category', category)
      formData.append('unit', unit)
      formData.append('price', price)
      formData.append('stock', stock)
      formData.append('discountPercent', discountPercent)
      formData.append('description', description)
      imageFiles.forEach((file) => formData.append('images', file))
      productHighlights.forEach((label) => formData.append('productHighlights', label))

      await axios.post('/api/admin/add-grocery', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })

      toast.success('Grocery added successfully')
      resetForm()
    } catch (error: unknown) {
      const message = axios.isAxiosError(error) ? error.response?.data?.message : undefined
      toast.error(message || 'Error adding grocery')
    } finally {
      setLoading(false)
    }
  }

  const handleSeed = async () => {
    setSeeding(true)
    try {
      const result = await axios.post('/api/admin/seed-groceries', {
        perCategory: 250,
      })

      const created = result.data?.created ?? 0
      toast.success(`Seeded ${created} grocery items`)
    } catch (error: unknown) {
      const message = axios.isAxiosError(error) ? error.response?.data?.message : undefined
      toast.error(message || 'Error seeding groceries')
    } finally {
      setSeeding(false)
    }
  }

  const glassPanel =
    'rounded-[1.9rem] border border-white/35 bg-white/55 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5 sm:p-7'
  const labelClass =
    'mb-1.5 block text-xs font-semibold uppercase tracking-[0.18em] text-[#335044] dark:text-white/60'
  const fieldClass =
    'w-full rounded-2xl border border-white/55 bg-white/60 px-4 py-2.5 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none placeholder:text-[#6b8176] focus:outline-none focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45 sm:py-3'

  return (
    <div>
      <header className="max-w-3xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
          FRESHIBY Admin
        </p>
        <h1 className="mt-2 text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] text-[#052614] dark:text-white sm:text-[2.85rem]">
          Add Grocery Item
        </h1>
        <p className="mt-3 text-sm leading-7 text-[#335044] dark:text-white/60">
          Create richer product pages with pack-size details, multiple photos, a full description, and the shopper
          highlights you want to surface.
        </p>
      </header>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]"
      >
        <section className={glassPanel}>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
              <div className="sm:col-span-2">
                <label className={labelClass}>Grocery Name</label>
                <input
                  type="text"
                  placeholder="Ex: Amul Gold Milk"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className={fieldClass}
                />
              </div>

              <div>
                <label className={labelClass}>Category</label>
                <select value={category} onChange={(event) => setCategory(event.target.value)} className={fieldClass}>
                  <option value="">Select category</option>
                  {CATEGORY_OPTIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass}>Quantity / pack size</label>
                <input
                  type="text"
                  placeholder="Ex: 200 ml, 1 kg, Pack of 6"
                  value={unit}
                  onChange={(event) => setUnit(event.target.value)}
                  className={fieldClass}
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  {quantitySuggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => setUnit(suggestion)}
                      className="rounded-full border border-white/55 bg-white/55 px-3 py-1 text-[11px] font-semibold text-[#335044] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white/70 dark:hover:bg-emerald-400/10"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className={labelClass}>Stock</label>
                <input
                  type="number"
                  min={0}
                  placeholder="Ex: 50"
                  value={stock}
                  onChange={(event) => setStock(event.target.value)}
                  className={fieldClass}
                />
              </div>

              <div>
                <label className={labelClass}>Discount (%)</label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  placeholder="Ex: 10"
                  value={discountPercent}
                  onChange={(event) => setDiscountPercent(event.target.value)}
                  className={fieldClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass}>
                  <span className="inline-flex items-center gap-2">
                    <IndianRupee className="h-4 w-4 text-emerald-700/80 dark:text-emerald-200/70" />
                    Price
                  </span>
                </label>
                <input
                  type="number"
                  placeholder="Enter price"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  className={fieldClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass}>Description</label>
                <textarea
                  placeholder="Write what makes this product useful, fresh, or different."
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className={`${fieldClass} min-h-[128px] py-3`}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Product page highlights</label>
              <div className="grid gap-3 sm:grid-cols-2">
                {PRODUCT_HIGHLIGHT_OPTIONS.map((label) => {
                  const active = productHighlights.includes(label)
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

            <div>
              <label className={labelClass}>
                <span className="inline-flex items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-emerald-700/80 dark:text-emerald-200/70" />
                  Product Images
                </span>
              </label>
              <div className="rounded-[1.65rem] border border-dashed border-white/55 bg-white/50 p-6 text-center shadow-sm backdrop-blur transition hover:bg-emerald-100/55 dark:border-white/10 dark:bg-white/5 dark:hover:bg-emerald-400/10">
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleImageUpload}
                  className="hidden"
                  id="imageUpload"
                />
                <label htmlFor="imageUpload" className="cursor-pointer text-sm font-semibold text-[#335044] dark:text-white/70">
                  <Upload className="mx-auto mb-2 h-7 w-7 text-emerald-700/80 dark:text-emerald-200/70" />
                  Drag and drop or click to upload
                </label>
                <p className="mt-2 text-[11px] text-[#6b8176] dark:text-white/45">
                  Min 1 image, max {MAX_IMAGES}. PNG, JPG, WebP up to 10MB each.
                </p>
              </div>

              {previewUrls.length ? (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {previewUrls.map((preview, index) => (
                    <div
                      key={`${preview}-${index}`}
                      className="relative overflow-hidden rounded-2xl border border-white/55 bg-white/70 p-2 shadow-sm dark:border-white/10 dark:bg-white/5"
                    >
                      <img src={preview} alt={`Preview ${index + 1}`} className="h-28 w-full rounded-xl object-cover" />
                      <button
                        type="button"
                        onClick={() => removeImage(index)}
                        className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white shadow-lg transition hover:bg-black/80"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              disabled={loading}
              type="submit"
              className={[
                'w-full rounded-2xl px-4 py-3 text-sm font-semibold text-white transition sm:py-3.5',
                loading
                  ? 'cursor-not-allowed bg-white/40 text-[#335044] shadow-sm backdrop-blur dark:bg-white/10 dark:text-white/60'
                  : 'bg-gradient-to-r from-emerald-600 to-green-500 shadow-[0_20px_44px_-26px_rgba(16,185,129,0.65)] hover:-translate-y-0.5 hover:shadow-[0_28px_62px_-32px_rgba(16,185,129,0.75)]',
              ].join(' ')}
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <Package className="h-5 w-5 animate-spin" /> Adding...
                </span>
              ) : (
                'Add Grocery'
              )}
            </motion.button>
          </form>
        </section>

        <section className={glassPanel}>
          <div className="mb-5 flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-emerald-700/80 dark:text-emerald-200/70" />
            <h2 className="text-lg font-extrabold tracking-[-0.02em] text-[#052614] dark:text-white">Live Preview</h2>
          </div>

          <div className="rounded-[1.65rem] border border-white/55 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
            {previewUrls[0] ? (
              <img src={previewUrls[0]} alt="Preview" className="h-36 w-full rounded-2xl object-cover sm:h-44" />
            ) : (
              <div className="flex h-36 w-full items-center justify-center rounded-2xl border border-dashed border-white/55 bg-white/40 text-xs text-[#6b8176] dark:border-white/10 dark:bg-white/5 dark:text-white/45 sm:h-44 sm:text-sm">
                Image preview appears here
              </div>
            )}

            {previewUrls.length > 1 ? (
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {previewUrls.slice(1).map((preview, index) => (
                  <img key={`${preview}-${index}`} src={preview} alt={`Thumbnail ${index + 2}`} className="h-14 w-14 rounded-xl object-cover" />
                ))}
              </div>
            ) : null}

            <div className="mt-5 space-y-3">
              <p className="text-lg font-extrabold tracking-[-0.02em] text-[#052614] dark:text-white">{name || 'Product Name'}</p>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="rounded-full border border-white/60 bg-white/55 px-3 py-1 text-[#335044] shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-white/70">
                  {category || 'Category'}
                </span>
                <span className="rounded-full border border-white/60 bg-white/55 px-3 py-1 text-[#335044] shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-white/70">
                  {unit || 'Quantity'}
                </span>
              </div>
              <p className="text-sm text-[#335044] dark:text-white/60">
                Price:{' '}
                <span className="font-semibold text-[#052614] dark:text-white">
                  {price ? `${'\u20B9'} ${price}` : 'Not set'}
                </span>
              </p>
              <p className="text-sm text-[#335044] dark:text-white/60">
                Stock:{' '}
                <span className="font-semibold text-[#052614] dark:text-white">{stock || '0'}</span>
              </p>
              <p className="text-sm text-[#335044] dark:text-white/60">
                Discount:{' '}
                <span className="font-semibold text-[#052614] dark:text-white">
                  {discountPercent ? `${discountPercent}%` : '0%'}
                </span>
              </p>
              <p className="text-sm leading-7 text-[#335044] dark:text-white/60">
                {description || 'Product description will appear here for customers.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {(productHighlights.length ? productHighlights : ['Fast delivery', 'Quality checked']).map((label) => (
                  <span
                    key={label}
                    className="rounded-full border border-emerald-200 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-800 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200"
                  >
                    {label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-[1.65rem] border border-emerald-200 bg-emerald-500/10 p-5 text-sm text-emerald-800 shadow-sm backdrop-blur dark:border-emerald-400/20 dark:text-emerald-200">
            <p className="font-extrabold tracking-[-0.02em]">Testing shortcut</p>
            <p className="mt-1 text-xs text-emerald-800/80 dark:text-emerald-200/70">
              Create 250 items in every category for load testing.
            </p>
            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              disabled={seeding}
              type="button"
              onClick={handleSeed}
              className={[
                'mt-4 w-full rounded-2xl px-4 py-3 text-sm font-semibold text-white transition',
                seeding
                  ? 'cursor-not-allowed bg-emerald-500/40 text-emerald-900 shadow-sm dark:bg-white/10 dark:text-white/60'
                  : 'bg-gradient-to-r from-emerald-600 to-green-500 shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] hover:-translate-y-0.5 hover:shadow-[0_28px_58px_-30px_rgba(16,185,129,0.72)]',
              ].join(' ')}
            >
              {seeding ? 'Seeding...' : 'Seed 2,500 test groceries'}
            </motion.button>
          </div>
        </section>
      </motion.div>
    </div>
  )
}

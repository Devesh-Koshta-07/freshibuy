'use client'

import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  ArrowLeft, Clock, ExternalLink, Globe, Loader2, Mail, MapPin,
  Phone, ShoppingBag, Star, Store as StoreIcon,
} from 'lucide-react'

const cardClass =
  'rounded-[1.75rem] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(28,43,28,0.96)_0%,rgba(15,26,15,0.98)_100%)] p-5 shadow-[0_24px_70px_-56px_rgba(0,0,0,0.45)] backdrop-blur-2xl'

type StoreData = {
  _id: string
  name: string
  logo?: string | null
  banner?: string | null
  address?: string | null
  about?: string | null
  phone?: string | null
  email?: string | null
  businessHours?: string | null
  website?: string | null
}

type Product = {
  _id: string
  name: string
  price: number
  unit: string
  image?: string
  category?: string
  stock?: number
  description?: string
}

export default function PublicStorePage() {
  const { storeId } = useParams<{ storeId: string }>()
  const [store, setStore] = useState<StoreData | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadStore = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/store/${storeId}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Store not found')
      setStore(data.store)
      setProducts(data.products ?? [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load store')
    } finally {
      setLoading(false)
    }
  }, [storeId])

  useEffect(() => { void loadStore() }, [loadStore])

  if (loading) {
    return (
      <div className="freshiby-luxe-page flex min-h-screen items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-emerald-400" />
      </div>
    )
  }

  if (error || !store) {
    return (
      <div className="freshiby-luxe-page flex min-h-screen flex-col items-center justify-center gap-4 px-4">
        <StoreIcon className="h-16 w-16 text-white/15" />
        <h1 className="text-2xl font-bold text-white/50">Store Not Found</h1>
        <p className="text-sm text-white/30">{error}</p>
        <Link href="/stores" className="mt-4 rounded-xl bg-emerald-500/15 px-4 py-2 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/25 transition">
          Browse Stores
        </Link>
      </div>
    )
  }

  return (
    <div className="freshiby-luxe-page min-h-screen pb-20">
      {/* Ambient */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-32 top-[-100px] h-[480px] w-[480px] rounded-full bg-gradient-to-br from-emerald-500/20 via-green-400/10 to-transparent blur-3xl" />
        <div className="absolute -right-40 top-20 h-[500px] w-[500px] rounded-full bg-gradient-to-br from-violet-500/15 via-fuchsia-400/8 to-transparent blur-3xl" />
      </div>

      {/* Banner */}
      <div className="relative h-48 w-full overflow-hidden bg-gradient-to-br from-emerald-900/60 to-green-900/40 sm:h-64">
        {store.banner && (
          <Image src={store.banner} alt="Banner" fill className="object-cover opacity-70" priority />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a1a0a] via-transparent to-transparent" />

        <div className="absolute left-4 top-6 sm:left-8">
          <Link
            href="/stores"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/30 px-4 py-2 text-xs font-semibold text-white/70 backdrop-blur transition hover:bg-black/50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Stores
          </Link>
        </div>
      </div>

      {/* Store Info */}
      <div className="relative mx-auto max-w-3xl px-4 sm:px-6">
        <div className="relative -mt-14 flex items-end gap-4">
          <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-3xl border-4 border-[#0a1a0a] bg-emerald-900/50 shadow-xl sm:h-28 sm:w-28">
            {store.logo ? (
              <Image src={store.logo} alt={store.name} fill className="object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <StoreIcon className="h-10 w-10 text-white/25" />
              </div>
            )}
          </div>
          <div className="min-w-0 pb-1">
            <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-white sm:text-3xl">
              {store.name}
            </h1>
            {store.address && (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-white/40">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                {store.address}
              </p>
            )}
          </div>
        </div>

        {/* About + Contact */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {store.about && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={`${cardClass} sm:col-span-2`}>
              <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400/60">About</h2>
              <p className="mt-2 text-sm leading-relaxed text-white/55">{store.about}</p>
            </motion.div>
          )}

          {(store.phone || store.email || store.businessHours || store.website) && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className={cardClass}>
              <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400/60">Contact</h2>
              <div className="mt-3 space-y-2.5">
                {store.phone && (
                  <a href={`tel:${store.phone}`} className="flex items-center gap-2 text-sm text-white/50 hover:text-emerald-300 transition">
                    <Phone className="h-3.5 w-3.5" /> {store.phone}
                  </a>
                )}
                {store.email && (
                  <a href={`mailto:${store.email}`} className="flex items-center gap-2 text-sm text-white/50 hover:text-emerald-300 transition">
                    <Mail className="h-3.5 w-3.5" /> {store.email}
                  </a>
                )}
                {store.businessHours && (
                  <p className="flex items-center gap-2 text-sm text-white/50">
                    <Clock className="h-3.5 w-3.5 shrink-0" /> {store.businessHours}
                  </p>
                )}
                {store.website && (
                  <a href={store.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-white/50 hover:text-emerald-300 transition">
                    <Globe className="h-3.5 w-3.5" /> Visit Website <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </motion.div>
          )}

          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className={cardClass}>
            <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400/60">Stats</h2>
            <div className="mt-3 grid grid-cols-2 gap-4">
              <div>
                <p className="text-2xl font-extrabold text-white">{products.length}</p>
                <p className="text-[11px] text-white/35">Products</p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-white">
                  {products.filter((p) => (p.stock ?? 0) > 0).length}
                </p>
                <p className="text-[11px] text-white/35">In Stock</p>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Products */}
        <section className="mt-8">
          <h2 className="mb-4 text-lg font-bold text-white">Products</h2>

          {products.length === 0 ? (
            <div className={`${cardClass} py-12 text-center`}>
              <ShoppingBag className="mx-auto h-10 w-10 text-white/15" />
              <p className="mt-3 text-sm text-white/35">No products listed yet.</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product, idx) => (
                <motion.div
                  key={product._id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.03 }}
                >
                  <Link
                    href={`/product/${product._id}`}
                    className={`${cardClass} group block transition hover:-translate-y-0.5`}
                  >
                    {product.image && (
                      <div className="relative mb-3 h-32 overflow-hidden rounded-2xl border border-white/10 bg-white/5">
                        <Image src={product.image} alt={product.name} fill className="object-cover transition group-hover:scale-[1.03]" sizes="300px" />
                      </div>
                    )}
                    <h3 className="text-sm font-bold text-white group-hover:text-emerald-300 transition">
                      {product.name}
                    </h3>
                    {product.category && (
                      <p className="mt-1 text-[10px] text-white/30">{product.category}</p>
                    )}
                    <div className="mt-2 flex items-center justify-between">
                      <p className="text-base font-extrabold text-emerald-400">
                        ₹{product.price}<span className="text-xs font-normal text-white/30">/{product.unit}</span>
                      </p>
                      {(product.stock ?? 0) > 0 ? (
                        <span className="text-[10px] font-semibold text-emerald-300/60">In Stock</span>
                      ) : (
                        <span className="text-[10px] font-semibold text-red-400/60">Out of Stock</span>
                      )}
                    </div>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

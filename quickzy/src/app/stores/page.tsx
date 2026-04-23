'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { motion } from 'framer-motion'
import {
  ArrowLeft, Clock, Loader2, MapPin, Search, Store as StoreIcon,
} from 'lucide-react'

const cardClass =
  'rounded-[1.75rem] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(28,43,28,0.96)_0%,rgba(15,26,15,0.98)_100%)] p-5 shadow-[0_24px_70px_-56px_rgba(0,0,0,0.45)] backdrop-blur-2xl'

type StoreResult = {
  _id: string
  name: string
  logo?: string | null
  banner?: string | null
  address?: string | null
  about?: string | null
  businessHours?: string | null
}

export default function StoreDiscoveryPage() {
  const [stores, setStores] = useState<StoreResult[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [city, setCity] = useState('')
  const [searched, setSearched] = useState(false)

  const loadStores = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ limit: '30' })
      if (query.trim()) params.set('q', query.trim())
      if (city.trim()) params.set('city', city.trim())

      const res = await fetch(`/api/store/search?${params}`)
      const data = await res.json()
      if (res.ok) setStores(data.stores ?? [])
      setSearched(true)
    } catch {
      // silent
    } finally {
      setLoading(false)
    }
  }, [query, city])

  useEffect(() => { void loadStores() }, []) // initial load

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    void loadStores()
  }

  return (
    <div className="freshiby-luxe-page min-h-screen px-4 pb-20 pt-24 sm:px-6">
      {/* Ambient */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-32 top-[-100px] h-[480px] w-[480px] rounded-full bg-gradient-to-br from-emerald-500/20 via-green-400/10 to-transparent blur-3xl" />
        <div className="absolute -right-40 top-20 h-[500px] w-[500px] rounded-full bg-gradient-to-br from-violet-500/15 via-fuchsia-400/8 to-transparent blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-4xl space-y-6">
        {/* Header */}
        <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/6 px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-white shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" />
            Dashboard
          </Link>

          <div className="mt-6 flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-[0_18px_40px_-20px_rgba(139,92,246,0.5)]">
              <StoreIcon className="h-7 w-7 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-white sm:text-4xl">
                Discover Stores
              </h1>
              <p className="mt-1 text-sm text-[var(--freshiby-text-muted)]">
                Find grocery stores near you
              </p>
            </div>
          </div>
        </motion.header>

        {/* Search */}
        <motion.form
          onSubmit={handleSearch}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="flex gap-3"
        >
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/25" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by store name..."
              className="w-full rounded-2xl border border-white/10 bg-white/5 py-3 pl-11 pr-4 text-sm text-white placeholder:text-white/25 outline-none focus:ring-2 focus:ring-emerald-400/30"
            />
          </div>
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City"
            className="w-28 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder:text-white/25 outline-none focus:ring-2 focus:ring-emerald-400/30 sm:w-36"
          />
          <button
            type="submit"
            className="shrink-0 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 px-5 py-3 text-sm font-bold text-white shadow-[0_14px_28px_-14px_rgba(34,197,94,0.5)] transition hover:-translate-y-0.5"
          >
            Search
          </button>
        </motion.form>

        {/* Results */}
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          </div>
        ) : stores.length === 0 ? (
          <div className={`${cardClass} py-16 text-center`}>
            <StoreIcon className="mx-auto h-12 w-12 text-white/15" />
            <h3 className="mt-4 text-lg font-bold text-white/50">
              {searched ? 'No stores found' : 'Search for stores'}
            </h3>
            <p className="mt-2 text-sm text-white/25">
              {searched ? 'Try a different search term or city.' : 'Enter a store name or city above.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stores.map((store, idx) => (
              <motion.div
                key={store._id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.03 }}
              >
                <Link href={`/store/${store._id}`} className={`${cardClass} block group transition hover:-translate-y-1`}>
                  {/* Banner */}
                  {store.banner && (
                    <div className="relative -mx-5 -mt-5 mb-4 h-24 overflow-hidden rounded-t-[1.75rem] border-b border-white/10">
                      <Image src={store.banner} alt="" fill className="object-cover opacity-60 group-hover:opacity-80 transition" />
                    </div>
                  )}

                  <div className="flex items-center gap-3">
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-white/5">
                      {store.logo ? (
                        <Image src={store.logo} alt={store.name} fill className="object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <StoreIcon className="h-5 w-5 text-white/20" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-bold text-white group-hover:text-emerald-300 transition">
                        {store.name}
                      </h3>
                      {store.address && (
                        <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-white/30">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {store.address}
                        </p>
                      )}
                    </div>
                  </div>

                  {store.about && (
                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-white/35">
                      {store.about}
                    </p>
                  )}

                  {store.businessHours && (
                    <p className="mt-2 flex items-center gap-1.5 text-[10px] text-white/25">
                      <Clock className="h-3 w-3" />
                      {store.businessHours}
                    </p>
                  )}
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

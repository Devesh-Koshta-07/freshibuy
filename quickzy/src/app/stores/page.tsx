'use client'

import { useCallback, useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { Loader2, MapPin, Search, Store as StoreIcon } from 'lucide-react'
import { useSession } from 'next-auth/react'
import Nav from '@/components/Nav'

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
  radiusKm?: number | null
  latitude?: number | null
  longitude?: number | null
}

export default function DiscoverStoresPage() {
  const [stores, setStores] = useState<StoreResult[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [cityFilter, setCityFilter] = useState('')
  const [nearMeActive, setNearMeActive] = useState(false)
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null)

  const { data: session } = useSession()
  const navUser = session?.user ? {
    ...session.user,
    _id: session.user.id,
    role: session.user.role as any
  } : null

  const loadStores = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (searchQuery) params.set('q', searchQuery)
      if (cityFilter) params.set('city', cityFilter)
      if (nearMeActive && userLocation) {
        params.set('lat', String(userLocation.lat))
        params.set('lng', String(userLocation.lng))
        params.set('radiusKm', '25')
      }
      params.set('limit', '30')

      const res = await fetch(`/api/store/search?${params.toString()}`)
      const data = await res.json()
      setStores(data.stores || [])
    } catch {
      setStores([])
    } finally {
      setLoading(false)
    }
  }, [searchQuery, cityFilter, nearMeActive, userLocation])

  useEffect(() => {
    loadStores()
  }, [loadStores])

  const handleNearMe = () => {
    if (nearMeActive) {
      setNearMeActive(false)
      return
    }
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude })
          setNearMeActive(true)
        },
        () => {
          alert('Location permission is required for "Stores Near Me".')
        },
      )
    }
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    loadStores()
  }

  return (
    <>
      <Nav user={navUser} />
      <div className="freshiby-luxe-page min-h-screen px-4 pb-20 pt-24 sm:px-6">
        <div className="mx-auto max-w-5xl space-y-8">
          {/* Header */}
          <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 shadow-[0_18px_40px_-20px_rgba(16,185,129,0.5)]">
              <StoreIcon className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-white sm:text-4xl">
              Discover Stores
            </h1>
            <p className="mt-2 text-sm text-[var(--freshiby-text-muted)]">
              Find grocery stores near you or search by name and city
            </p>
          </motion.header>

          {/* Search & Filters */}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <form onSubmit={handleSearchSubmit} className={`${cardClass} space-y-4`}>
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
                  <input
                    type="text"
                    placeholder="Search stores by name..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-2xl border border-white/10 bg-white/5 py-3 pl-11 pr-4 text-sm font-semibold text-white placeholder-white/25 outline-none transition focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
                <div className="relative flex-1">
                  <MapPin className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
                  <input
                    type="text"
                    placeholder="Filter by city..."
                    value={cityFilter}
                    onChange={(e) => setCityFilter(e.target.value)}
                    className="w-full rounded-2xl border border-white/10 bg-white/5 py-3 pl-11 pr-4 text-sm font-semibold text-white placeholder-white/25 outline-none transition focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleNearMe}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                    nearMeActive
                      ? 'bg-emerald-500 text-white shadow-[0_12px_28px_-14px_rgba(16,185,129,0.5)]'
                      : 'border border-white/10 bg-white/5 text-white/50 hover:bg-white/10 hover:text-white/70'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  {nearMeActive ? 'Near Me — Active' : 'Stores Near Me'}
                </button>

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 px-5 py-2.5 text-xs font-bold text-white shadow-[0_12px_28px_-14px_rgba(16,185,129,0.5)] transition hover:-translate-y-0.5"
                >
                  <Search className="h-3.5 w-3.5" />
                  Search
                </button>
              </div>
            </form>
          </motion.div>

          {/* Results */}
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-10 w-10 animate-spin text-emerald-400" />
            </div>
          ) : stores.length === 0 ? (
            <div className={`${cardClass} py-12 text-center`}>
              <StoreIcon className="mx-auto h-12 w-12 text-white/15" />
              <p className="mt-3 text-sm font-semibold text-white/40">No stores found</p>
              <p className="mt-1 text-xs text-white/25">Try a different search or expand your area</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {stores.map((store, idx) => (
                <motion.div
                  key={String(store._id)}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.04 }}
                >
                  <Link
                    href={`/store/${store._id}`}
                    className={`${cardClass} group block transition hover:-translate-y-1 hover:shadow-lg`}
                  >
                    {/* Store Banner/Logo */}
                    <div className="relative mb-3 h-28 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-emerald-900/50 to-green-900/30">
                      {store.banner ? (
                        <Image src={store.banner} alt={store.name} fill className="object-cover opacity-70 transition group-hover:opacity-90" sizes="400px" />
                      ) : null}
                      <div className="absolute bottom-2 left-2">
                        <div className="relative h-10 w-10 overflow-hidden rounded-xl border-2 border-white/20 bg-emerald-900/60 shadow-lg">
                          {store.logo ? (
                            <Image src={store.logo} alt={store.name} fill className="object-cover" sizes="40px" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <StoreIcon className="h-4 w-4 text-white/40" />
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <h3 className="text-sm font-bold text-white group-hover:text-emerald-300 transition">
                      {store.name}
                    </h3>
                    {store.address && (
                      <p className="mt-1 flex items-center gap-1 text-[10px] text-white/35">
                        <MapPin className="h-3 w-3 shrink-0" />
                        {store.address}
                      </p>
                    )}
                    {store.about && (
                      <p className="mt-2 line-clamp-2 text-xs text-white/40">{store.about}</p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-2">
                      {store.radiusKm && (
                        <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
                          Delivers within {store.radiusKm}km
                        </span>
                      )}
                      {store.businessHours && (
                        <span className="rounded-full bg-white/5 px-2.5 py-1 text-[10px] font-semibold text-white/40">
                          {store.businessHours}
                        </span>
                      )}
                    </div>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  )
}

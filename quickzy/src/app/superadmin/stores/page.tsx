'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Store, Loader2, Search, Ban, ShieldCheck, Pause, RefreshCw } from 'lucide-react'
import toast from 'react-hot-toast'

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(119,26,19,0.35)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

type StoreItem = {
  _id: string
  name: string
  email: string
  storeProfile?: { name?: string; address?: string }
  sellerStatus?: { isApproved?: boolean; isSuspended?: boolean; isBanned?: boolean }
  createdAt: string
}

export default function StoresPage() {
  const [stores, setStores] = useState<StoreItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)

  const loadStores = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' })
      if (search) params.set('search', search)
      const res = await fetch(`/api/superadmin/stores?${params}`, { credentials: 'include' })
      const data = await res.json()
      if (res.ok) {
        setStores(data.items || data.stores || [])
        setTotalPages(data.pages || 1)
      }
    } catch {
      toast.error('Failed to load stores')
    } finally {
      setLoading(false)
    }
  }, [page, search])

  useEffect(() => { void loadStores() }, [loadStores])

  const updateStatus = async (storeId: string, action: string) => {
    try {
      const res = await fetch(`/api/superadmin/stores`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ storeId, action }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message)
      toast.success(`Store ${action}d successfully!`)
      void loadStores()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Action failed')
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 pb-16 sm:px-6">
      <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-[#2e0a0a] dark:text-white">Store Management</h1>
        <p className="mt-2 text-sm text-[#6b3a3a] dark:text-white/60">Manage all registered stores — activate, suspend, or ban.</p>
      </motion.header>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b3a3a] dark:text-white/40" />
        <input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1) }}
          placeholder="Search stores..."
          className="w-full rounded-2xl border border-white/30 bg-white/70 py-3 pl-11 pr-4 text-sm text-[#2e0a0a] dark:border-white/10 dark:bg-white/5 dark:text-white"
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-red-400" /></div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stores.map((store) => {
            const suspended = store.sellerStatus?.isSuspended
            const banned = store.sellerStatus?.isBanned
            return (
              <motion.div key={store._id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={`${cardClass} ${banned ? 'opacity-60' : ''}`}>
                <div className="mb-3 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-red-400 to-rose-500">
                    <Store className="h-5 w-5 text-white" />
                  </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#2e0a0a] dark:text-white">
                      {store.storeProfile?.name || store.name}
                      </p>
                      <p className="truncate text-xs text-[#6b3a3a] dark:text-white/40">{store.email}</p>
                    </div>
                  </div>

                {store.storeProfile?.address && (
                  <p className="mb-3 text-xs text-[#6b3a3a] dark:text-white/40">{store.storeProfile.address}</p>
                )}

                <div className="flex flex-wrap gap-2">
                  {banned ? (
                    <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-red-800 dark:bg-red-500/15 dark:text-red-200">Banned</span>
                  ) : suspended ? (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">Suspended</span>
                  ) : (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200">Active</span>
                  )}
                </div>

                <div className="mt-4 flex gap-2 border-t border-black/5 pt-4 dark:border-white/10">
                  {!banned && (
                    <>
                      {suspended ? (
                        <button onClick={() => updateStatus(store._id, 'activate')} className="flex items-center gap-1 rounded-xl bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300">
                          <ShieldCheck className="h-3.5 w-3.5" /> Activate
                        </button>
                      ) : (
                        <button onClick={() => updateStatus(store._id, 'suspend')} className="flex items-center gap-1 rounded-xl bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300">
                          <Pause className="h-3.5 w-3.5" /> Suspend
                        </button>
                      )}
                      <button onClick={() => updateStatus(store._id, 'ban')} className="flex items-center gap-1 rounded-xl bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-500/20 dark:text-red-300">
                        <Ban className="h-3.5 w-3.5" /> Ban
                      </button>
                    </>
                  )}
                  {banned && (
                    <button onClick={() => updateStatus(store._id, 'activate')} className="flex items-center gap-1 rounded-xl bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300">
                      <RefreshCw className="h-3.5 w-3.5" /> Reinstate
                    </button>
                  )}
                </div>
              </motion.div>
            )
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="rounded-xl border border-white/30 bg-white/60 px-4 py-2 text-sm font-semibold disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-white/60">Previous</button>
          <span className="text-sm font-semibold text-[#6b3a3a] dark:text-white/60">Page {page} of {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} className="rounded-xl border border-white/30 bg-white/60 px-4 py-2 text-sm font-semibold disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-white/60">Next</button>
        </div>
      )}
    </div>
  )
}

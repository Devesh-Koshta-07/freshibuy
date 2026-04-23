'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Users, Loader2, Search, Wallet, Plus, Minus } from 'lucide-react'
import toast from 'react-hot-toast'

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(119,26,19,0.35)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

type UserItem = {
  _id: string
  name: string
  email: string
  role: string
  image?: string
  creditBalance?: number
  createdAt: string
}

export default function UsersPage() {
  const [users, setUsers] = useState<UserItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [walletModal, setWalletModal] = useState<{ userId: string; name: string } | null>(null)
  const [walletAmount, setWalletAmount] = useState('')
  const [walletReason, setWalletReason] = useState('')
  const [walletAction, setWalletAction] = useState<'credit' | 'debit'>('credit')

  const loadUsers = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' })
      if (search) params.set('search', search)
      const res = await fetch(`/api/superadmin/users?${params}`, { credentials: 'include' })
      const data = await res.json()
      if (res.ok) {
        setUsers(data.items || data.users || [])
        setTotalPages(data.pages || 1)
      }
    } catch {
      toast.error('Failed to load users')
    } finally {
      setLoading(false)
    }
  }, [page, search])

  useEffect(() => { void loadUsers() }, [loadUsers])

  const adjustWallet = async () => {
    if (!walletModal || !walletAmount) return
    try {
      const res = await fetch('/api/superadmin/users', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          userId: walletModal.userId,
          action: 'wallet_adjust',
          amount: walletAction === 'credit' ? Number(walletAmount) : -Number(walletAmount),
          reason: walletReason || `Manual ${walletAction} by Super Admin`,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message)
      toast.success(`₹${walletAmount} ${walletAction}ed to ${walletModal.name}`)
      setWalletModal(null)
      setWalletAmount('')
      setWalletReason('')
      void loadUsers()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to adjust wallet')
    }
  }

  const roleColors: Record<string, string> = {
    user: 'bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300',
    admin: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
    moderator: 'bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300',
    superadmin: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
    deliveryboy: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 pb-16 sm:px-6">
      <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-[#2e0a0a] dark:text-white">User Management</h1>
        <p className="mt-2 text-sm text-[#6b3a3a] dark:text-white/60">Manage user accounts and credit wallets.</p>
      </motion.header>

      <div className="relative max-w-md">
        <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b3a3a] dark:text-white/40" />
        <input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1) }}
          placeholder="Search users..."
          className="w-full rounded-2xl border border-white/30 bg-white/70 py-3 pl-11 pr-4 text-sm text-[#2e0a0a] dark:border-white/10 dark:bg-white/5 dark:text-white"
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-red-400" /></div>
      ) : (
        <div className={`${cardClass} overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-black/5 text-left text-[11px] font-semibold uppercase tracking-[0.15em] text-[#6b3a3a] dark:border-white/10 dark:text-white/40">
                <th className="pb-3 pr-4">User</th>
                <th className="pb-3 pr-4">Role</th>
                <th className="pb-3 pr-4">Credits</th>
                <th className="pb-3 pr-4">Joined</th>
                <th className="pb-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/5">
              {users.map((user) => (
                <tr key={user._id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                  <td className="py-3 pr-4">
                    <div>
                      <p className="font-semibold text-[#2e0a0a] dark:text-white">{user.name}</p>
                      <p className="text-xs text-[#6b3a3a] dark:text-white/40">{user.email}</p>
                    </div>
                  </td>
                  <td className="py-3 pr-4">
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${roleColors[user.role] || roleColors.user}`}>
                      {user.role}
                    </span>
                  </td>
                  <td className="py-3 pr-4 font-semibold text-emerald-700 dark:text-emerald-300">
                    ₹{user.creditBalance || 0}
                  </td>
                  <td className="py-3 pr-4 text-xs text-[#6b3a3a] dark:text-white/40">
                    {new Date(user.createdAt).toLocaleDateString('en-IN')}
                  </td>
                  <td className="py-3">
                    <button
                      onClick={() => setWalletModal({ userId: user._id, name: user.name })}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                    >
                      <Wallet className="h-3.5 w-3.5" /> Adjust
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {users.length === 0 && (
            <p className="py-12 text-center text-sm text-[#6b3a3a] dark:text-white/40">No users found.</p>
          )}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="rounded-xl border border-white/30 bg-white/60 px-4 py-2 text-sm font-semibold disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-white/60">Previous</button>
          <span className="text-sm font-semibold text-[#6b3a3a] dark:text-white/60">Page {page} of {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} className="rounded-xl border border-white/30 bg-white/60 px-4 py-2 text-sm font-semibold disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-white/60">Next</button>
        </div>
      )}

      {/* Wallet adjustment modal */}
      {walletModal && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setWalletModal(null)}>
          <motion.div
            initial={{ scale: 0.95, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="mx-4 w-full max-w-md rounded-[2rem] border border-white/20 bg-white/95 p-8 shadow-2xl dark:border-white/10 dark:bg-[#1a0a0a]/95"
          >
            <h2 className="text-xl font-extrabold text-[#2e0a0a] dark:text-white">Adjust Wallet</h2>
            <p className="mt-1 text-sm text-[#6b3a3a] dark:text-white/60">For: {walletModal.name}</p>

            <div className="mt-5 space-y-3">
              <div className="flex gap-2">
                <button
                  onClick={() => setWalletAction('credit')}
                  className={`flex flex-1 items-center justify-center gap-1 rounded-xl py-2.5 text-sm font-semibold transition ${walletAction === 'credit' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-white/40 text-[#6b3a3a] dark:bg-white/5 dark:text-white/50'}`}
                >
                  <Plus className="h-4 w-4" /> Credit
                </button>
                <button
                  onClick={() => setWalletAction('debit')}
                  className={`flex flex-1 items-center justify-center gap-1 rounded-xl py-2.5 text-sm font-semibold transition ${walletAction === 'debit' ? 'bg-red-500/15 text-red-700 dark:text-red-300' : 'bg-white/40 text-[#6b3a3a] dark:bg-white/5 dark:text-white/50'}`}
                >
                  <Minus className="h-4 w-4" /> Debit
                </button>
              </div>

              <input
                type="number"
                value={walletAmount}
                onChange={(e) => setWalletAmount(e.target.value)}
                placeholder="Amount (₹)"
                className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm dark:border-white/10 dark:bg-white/5 dark:text-white"
              />
              <input
                value={walletReason}
                onChange={(e) => setWalletReason(e.target.value)}
                placeholder="Reason"
                className="w-full rounded-xl border border-white/30 bg-white/70 px-4 py-3 text-sm dark:border-white/10 dark:bg-white/5 dark:text-white"
              />
              <button onClick={adjustWallet} className="w-full rounded-2xl bg-gradient-to-r from-red-500 to-rose-600 py-3 text-sm font-semibold text-white transition hover:-translate-y-0.5">
                Confirm Adjustment
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  )
}

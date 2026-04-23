'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { DollarSign, Loader2, Download, Filter, ArrowUpDown } from 'lucide-react'
import toast from 'react-hot-toast'

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(119,26,19,0.35)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

type LedgerEntry = {
  _id: string
  order: string
  store: { _id: string; name?: string }
  user: { _id: string; name?: string }
  grossAmount: number
  commissionPercent: number
  commissionAmount: number
  netPayout: number
  status: 'captured' | 'settled' | 'failed' | 'refunded'
  createdAt: string
  settledAt?: string
}

const statusColors: Record<string, string> = {
  captured: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200',
  settled: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200',
  failed: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-200',
  refunded: 'bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-200',
}

export default function LedgerPage() {
  const [entries, setEntries] = useState<LedgerEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [escrowBalance, setEscrowBalance] = useState(0)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' })
      if (statusFilter) params.set('status', statusFilter)

      const [ledgerRes, escrowRes] = await Promise.all([
        fetch(`/api/superadmin/ledger?${params}`, { credentials: 'include' }),
        fetch('/api/superadmin/escrow-balance', { credentials: 'include' }),
      ])

      const ledgerData = await ledgerRes.json()
      const escrowData = await escrowRes.json()

      if (ledgerRes.ok) {
        setEntries(ledgerData.items || [])
        setTotalPages(ledgerData.pages || 1)
      }
      if (escrowRes.ok) {
        setEscrowBalance(escrowData.escrowBalance || 0)
      }
    } catch {
      toast.error('Failed to load ledger')
    } finally {
      setLoading(false)
    }
  }, [page, statusFilter])

  useEffect(() => { void loadData() }, [loadData])

  const exportCSV = async () => {
    try {
      const res = await fetch('/api/superadmin/ledger?limit=1000&format=csv', { credentials: 'include' })
      const data = await res.json()
      if (!res.ok) throw new Error('Export failed')

      const rows = (data.items || []).map((e: any) =>
        [e._id, e.order, e.grossAmount, e.commissionAmount, e.netPayout, e.status, e.createdAt].join(',')
      )
      const csv = ['ID,Order,Gross,Commission,Net Payout,Status,Date', ...rows].join('\n')
      const blob = new Blob([csv], { type: 'text/csv' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `ledger_export_${new Date().toISOString().split('T')[0]}.csv`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('CSV exported!')
    } catch {
      toast.error('Export failed')
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 pb-16 sm:px-6">
      <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-[#2e0a0a] dark:text-white">
          Financial Ledger
        </h1>
        <p className="mt-2 text-sm text-[#6b3a3a] dark:text-white/60">
          Complete escrow transaction history with settlement tracking.
        </p>
      </motion.header>

      {/* Escrow summary */}
      <div className={`${cardClass} flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-red-500 to-rose-600">
            <DollarSign className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#6b3a3a] dark:text-white/40">Live Escrow Balance</p>
            <p className="text-2xl font-extrabold text-[#2e0a0a] dark:text-white">₹{escrowBalance.toLocaleString('en-IN')}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
            className="rounded-xl border border-white/30 bg-white/70 px-3 py-2 text-sm dark:border-white/10 dark:bg-white/5 dark:text-white"
          >
            <option value="">All statuses</option>
            <option value="captured">Captured</option>
            <option value="settled">Settled</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
          </select>
          <button onClick={exportCSV} className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/70 px-3 py-2 text-sm font-semibold transition hover:bg-white/90 dark:border-white/10 dark:bg-white/5 dark:text-white">
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-red-400" /></div>
      ) : (
        <div className={`${cardClass} overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-black/5 text-left text-[11px] font-semibold uppercase tracking-[0.15em] text-[#6b3a3a] dark:border-white/10 dark:text-white/40">
                <th className="pb-3 pr-4">Order</th>
                <th className="pb-3 pr-4">Store</th>
                <th className="pb-3 pr-4">Gross</th>
                <th className="pb-3 pr-4">Commission</th>
                <th className="pb-3 pr-4">Net Payout</th>
                <th className="pb-3 pr-4">Status</th>
                <th className="pb-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/5">
              {entries.map((entry) => (
                <tr key={entry._id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                  <td className="py-3 pr-4 font-mono text-xs">{entry.order?.toString().slice(-8)}</td>
                  <td className="py-3 pr-4">{(entry.store as any)?.name || '—'}</td>
                  <td className="py-3 pr-4 font-semibold">₹{entry.grossAmount}</td>
                  <td className="py-3 pr-4 text-[#6b3a3a] dark:text-white/50">₹{entry.commissionAmount} ({entry.commissionPercent}%)</td>
                  <td className="py-3 pr-4 font-semibold text-emerald-700 dark:text-emerald-300">₹{entry.netPayout}</td>
                  <td className="py-3 pr-4">
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${statusColors[entry.status]}`}>
                      {entry.status}
                    </span>
                  </td>
                  <td className="py-3 text-xs text-[#6b3a3a] dark:text-white/40">
                    {new Date(entry.createdAt).toLocaleDateString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {entries.length === 0 && (
            <p className="py-12 text-center text-sm text-[#6b3a3a] dark:text-white/40">No transactions found.</p>
          )}
        </div>
      )}

      {/* Pagination */}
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

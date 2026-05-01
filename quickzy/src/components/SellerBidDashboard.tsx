'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Activity, ArrowRight, Clock, DollarSign, Flame, Gavel, Loader2, Lock, Send, TrendingUp, Trophy, Users, X, Zap } from 'lucide-react'
import toast from 'react-hot-toast'
import { useSession } from 'next-auth/react'

type Cluster = { id: string; categoryPath: string; city: string; area?: string; signals: number; priceCeiling: number; status: string; isFlashCell: boolean; broadcastAt?: string; expiryAt?: string; createdAt: string }
type Bid = { id: string; unitPrice: number; deliveryHours: number; bidScore: number; depositAmount: number; status: string; createdAt: string }

const fmtCat = (p: string) => p.replace(/^grocery\//, '').split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
const statusBadge: Record<string, string> = { active: 'bg-emerald-500/12 text-emerald-300', broadcast: 'bg-violet-500/12 text-violet-300', won: 'bg-blue-500/12 text-blue-300', submitted: 'bg-amber-500/12 text-amber-300', lost: 'bg-red-500/12 text-red-300' }

export default function SellerBidDashboard() {
  const { data: session } = useSession()
  const [clusters, setClusters] = useState<Cluster[]>([])
  const [loading, setLoading] = useState(true)
  const [bidModal, setBidModal] = useState<Cluster | null>(null)
  const [myBids, setMyBids] = useState<Record<string, Bid[]>>({})
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({ unitPrice: '', deliveryHours: '24' })

  const isSeller = session?.user?.role === 'admin' || session?.user?.role === 'superadmin'

  const load = useCallback(async () => {
    if (!isSeller) { setLoading(false); return }
    setLoading(true)
    try {
      const res = await fetch('/api/pulse/clusters?status=active,broadcast&limit=50')
      const data = await res.json()
      setClusters(data.clusters ?? [])
    } catch { setClusters([]) }
    finally { setLoading(false) }
  }, [isSeller])

  useEffect(() => { void load() }, [load])

  if (!isSeller) return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <Lock className="h-10 w-10 text-amber-400/40" />
      <p className="mt-3 text-sm font-semibold text-white/40">Seller access required</p>
      <p className="mt-1 text-xs text-white/25">Only approved sellers can bid on demand clusters.</p>
    </div>
  )

  const loadBids = async (clusterId: string) => {
    try {
      const res = await fetch(`/api/pulse/clusters/${clusterId}/bid`)
      const data = await res.json()
      setMyBids(prev => ({ ...prev, [clusterId]: data.bids ?? [] }))
    } catch { /* ignore */ }
  }

  const submitBid = async () => {
    if (!bidModal) return
    const price = parseFloat(form.unitPrice)
    const hours = parseInt(form.deliveryHours)
    if (!price || price <= 0) { toast.error('Enter a valid price'); return }
    if (!hours || hours < 1) { toast.error('Enter valid delivery hours'); return }

    setSubmitting(true)
    try {
      const res = await fetch(`/api/pulse/clusters/${bidModal.id}/bid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unitPrice: price, deliveryHours: hours }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message)
      toast.success(`Bid submitted! Score: ${data.bid.bidScore}`)
      setBidModal(null)
      setForm({ unitPrice: '', deliveryHours: '24' })
      await load()
      await loadBids(bidModal.id)
    } catch (err: any) {
      toast.error(err.message || 'Bid failed')
    } finally { setSubmitting(false) }
  }

  if (loading) return <div className="flex items-center justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-violet-400" /></div>

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600"><Gavel className="h-6 w-6 text-white" /></div>
          <div><h2 className="text-xl font-bold text-white">Supply Cell Bids</h2><p className="text-xs text-white/40">Bid on demand clusters to win supply contracts</p></div>
        </div>
        <button onClick={() => void load()} className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-white/60 hover:bg-white/10">Refresh</button>
      </div>

      {!clusters.length && <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-10 text-center"><Activity className="mx-auto h-10 w-10 text-white/20" /><p className="mt-3 text-sm text-white/40">No active clusters available for bidding right now</p></div>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {clusters.map((c, i) => (
          <motion.div key={c.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
            className="group relative rounded-[1.5rem] border border-white/8 bg-white/[0.03] p-5 transition hover:border-white/14 hover:bg-white/[0.05]"
          >
            {c.isFlashCell && <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-orange-500/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-orange-300"><Flame className="h-3 w-3" />Flash</div>}
            <p className="text-base font-bold text-white">{fmtCat(c.categoryPath)}</p>
            <p className="mt-1 text-xs text-white/40">{c.area ? `${c.area}, ${c.city}` : c.city}</p>

            <div className="mt-3 flex items-center gap-4 text-xs text-white/50">
              <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{c.signals}</span>
              <span className="flex items-center gap-1"><DollarSign className="h-3.5 w-3.5" />₹{c.priceCeiling} cap</span>
              <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold ${statusBadge[c.status] || 'bg-white/5 text-white/40'}`}>{c.status}</span>
            </div>

            <div className="mt-4 flex gap-2">
              <button onClick={() => { setBidModal(c); setForm({ unitPrice: String(Math.floor(c.priceCeiling * 0.85)), deliveryHours: '24' }) }}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-600 px-4 py-2.5 text-xs font-bold text-white shadow transition hover:opacity-90"
              ><Send className="h-3.5 w-3.5" />Place Bid</button>
              <button onClick={() => void loadBids(c.id)}
                className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs font-semibold text-white/60 hover:bg-white/10"
              >Bids</button>
            </div>

            {/* Inline bid list */}
            {myBids[c.id]?.length ? (
              <div className="mt-3 space-y-1.5">
                {myBids[c.id].map(b => (
                  <div key={b.id} className="flex items-center gap-2 rounded-lg border border-white/6 bg-white/[0.02] px-3 py-2 text-xs">
                    <span className="font-semibold text-white">₹{b.unitPrice}</span>
                    <span className="text-white/30">·</span>
                    <span className="text-white/50">{b.deliveryHours}h</span>
                    <span className="text-white/30">·</span>
                    <span className="text-white/50">Score: {b.bidScore}</span>
                    <span className={`ml-auto rounded-full px-1.5 py-0.5 text-[9px] font-bold ${statusBadge[b.status] || 'bg-white/5 text-white/40'}`}>{b.status}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </motion.div>
        ))}
      </div>

      {/* Bid Modal */}
      <AnimatePresence>
        {bidModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setBidModal(null)}>
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} onClick={e => e.stopPropagation()}
              className="w-full max-w-md rounded-[2rem] border border-white/10 bg-[linear-gradient(180deg,rgba(28,43,28,0.98)_0%,rgba(15,26,15,0.99)_100%)] p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-3"><Gavel className="h-6 w-6 text-violet-400" /><h3 className="text-lg font-bold text-white">Place Bid</h3></div>
                <button onClick={() => setBidModal(null)} className="rounded-lg p-1.5 text-white/40 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
              </div>

              <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4 mb-5">
                <p className="text-sm font-bold text-white">{fmtCat(bidModal.categoryPath)}</p>
                <p className="text-xs text-white/40 mt-1">{bidModal.area ? `${bidModal.area}, ${bidModal.city}` : bidModal.city} · {bidModal.signals} signals</p>
                <p className="text-xs text-emerald-300 mt-1">Price ceiling: ₹{bidModal.priceCeiling}</p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-white/50 mb-1.5 block">Unit Price (₹)</label>
                  <input type="number" value={form.unitPrice} onChange={e => setForm(f => ({ ...f, unitPrice: e.target.value }))} placeholder={`Max ₹${bidModal.priceCeiling}`}
                    className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-white/25 outline-none focus:border-violet-500/50" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-white/50 mb-1.5 block">Delivery Time (hours)</label>
                  <input type="number" value={form.deliveryHours} onChange={e => setForm(f => ({ ...f, deliveryHours: e.target.value }))} placeholder="24"
                    className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-white/25 outline-none focus:border-violet-500/50" />
                </div>

                <div className="rounded-xl border border-amber-500/15 bg-amber-500/5 p-3 text-xs text-amber-200/70">
                  <p className="font-semibold text-amber-300 mb-1">Commitment Deposit</p>
                  <p>10% deposit of ₹{Math.round(parseFloat(form.unitPrice || '0') * bidModal.signals * 0.1)} will be held. Forfeited if you don't deliver.</p>
                </div>

                <button onClick={() => void submitBid()} disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-600 py-3.5 text-sm font-bold text-white shadow-lg transition hover:opacity-90 disabled:opacity-50"
                >{submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{submitting ? 'Submitting...' : 'Submit Bid'}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

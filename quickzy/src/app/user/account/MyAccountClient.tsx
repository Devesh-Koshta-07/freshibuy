'use client'

import Image from 'next/image'
import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import { CheckCircle2, Clock, Loader2, PackagePlus, Sparkles, Store, UserCircle2, Wallet, XCircle } from 'lucide-react'

import Nav from '@/components/Nav'
import { PRODUCT_CATEGORIES, PRODUCT_UNITS } from '@/lib/marketplace/constants'
import { useSellerWorkspace, type SellerRequestItem } from '@/hooks/useSellerWorkspace'
import type { IUser } from '@/redux/userSlice'

const safeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
const money = (amount: number) => `${'\u20B9'}${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.max(0, amount))}`

function StatusPill({ status }: { status: SellerRequestItem['status'] }) {
  const base = 'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-semibold shadow-sm'
  if (status === 'approved') {
    return (
      <span className={`${base} border-emerald-300/16 bg-emerald-400/10 text-emerald-100`}>
        <CheckCircle2 className="h-3.5 w-3.5" /> Approved
      </span>
    )
  }
  if (status === 'rejected') {
    return (
      <span className={`${base} border-red-300/16 bg-red-400/10 text-red-100`}>
        <XCircle className="h-3.5 w-3.5" /> Rejected
      </span>
    )
  }
  return (
    <span className={`${base} border-white/10 bg-white/[0.04] text-white/68`}>
      <Clock className="h-3.5 w-3.5" /> Pending
    </span>
  )
}

function StatCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4 shadow-[0_20px_44px_-34px_rgba(0,0,0,0.72)]">
      <p className="text-[0.7rem] font-semibold uppercase tracking-[0.24em] text-white/36">{label}</p>
      <p className="mt-3 text-2xl font-bold tracking-[-0.04em] text-white">{value}</p>
      <p className="mt-2 text-sm text-white/46">{hint}</p>
    </div>
  )
}

export default function MyAccountClient({ user }: { user: IUser }) {
  const reduceMotion = useReducedMotion()
  const {
    stores,
    requests,
    earnings,
    loading,
    submitting,
    productName,
    setProductName,
    productDescription,
    setProductDescription,
    productCategory,
    setProductCategory,
    productUnit,
    setProductUnit,
    productPrice,
    setProductPrice,
    availableQuantity,
    setAvailableQuantity,
    pickupLocation,
    setPickupLocation,
    suggestedStore,
    setSuggestedStore,
    commissionOfferPercentage,
    setCommissionOfferPercentage,
    images,
    fileRef,
    loadAll,
    onPickImages,
    submit,
    actOnRequest,
    stats,
  } = useSellerWorkspace()

  const panel = 'freshiby-luxe-panel-strong p-6 sm:p-7'
  const inputClass = 'freshiby-luxe-input text-sm'

  return (
    <div className="freshiby-luxe-page">
      <Nav user={user} />

      <main className="mx-auto w-[92%] max-w-7xl pb-24 pt-24 sm:pt-28">
        <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="text-[0.78rem] font-semibold uppercase tracking-[0.3em] text-emerald-300/88">My account</p>
            <h1 className="mt-3 text-4xl font-bold tracking-[-0.05em] text-white sm:text-[3.35rem]">Sell on Freshiby</h1>
            <p className="mt-3 text-sm leading-8 text-white/56 sm:text-[1.03rem]">
              Manage your seller profile, submit products to stores, review counter offers, and keep your request pipeline moving.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href="/user/seller" className="freshiby-luxe-chip text-sm font-semibold text-white/80">
              <Store className="h-4 w-4 text-orange-200/80" />
              Seller dashboard
            </Link>
            <button onClick={() => void loadAll()} className="freshiby-luxe-chip text-sm font-semibold text-white/70">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-emerald-300" />}
              Refresh data
            </button>
          </div>
        </header>

        <div className="mt-8 grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <section className={panel}>
            <div className="relative z-[1]">
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-orange-200/80">Seller intake</p>
                  <h2 className="mt-2 text-2xl font-bold tracking-[-0.04em] text-white">List a new product</h2>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-orange-300/18 bg-orange-400/10 text-orange-100 shadow-[0_18px_36px_-24px_rgba(255,132,0,0.55)]">
                  <PackagePlus className="h-5 w-5" />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Product name</label>
                  <input value={productName} onChange={(event) => setProductName(event.target.value)} className={inputClass} />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Description</label>
                  <textarea
                    value={productDescription}
                    onChange={(event) => setProductDescription(event.target.value)}
                    className={`${inputClass} min-h-[132px] py-3`}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Category</label>
                  <select value={productCategory} onChange={(event) => setProductCategory(event.target.value)} className={inputClass}>
                    {PRODUCT_CATEGORIES.map((category) => (
                      <option key={category}>{category}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Unit</label>
                  <select value={productUnit} onChange={(event) => setProductUnit(event.target.value)} className={inputClass}>
                    {PRODUCT_UNITS.map((unit) => (
                      <option key={unit}>{unit}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Price</label>
                  <input value={productPrice} onChange={(event) => setProductPrice(event.target.value)} className={inputClass} inputMode="numeric" />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Quantity</label>
                  <input value={availableQuantity} onChange={(event) => setAvailableQuantity(event.target.value)} className={inputClass} inputMode="numeric" />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Pickup location</label>
                  <input value={pickupLocation} onChange={(event) => setPickupLocation(event.target.value)} className={inputClass} />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Store target</label>
                  <select value={suggestedStore} onChange={(event) => setSuggestedStore(event.target.value)} className={inputClass}>
                    <option value="">Choose a store</option>
                    {stores.map((store) => (
                      <option key={store._id} value={store._id}>
                        {store.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Commission offer</label>
                  <input
                    value={commissionOfferPercentage}
                    onChange={(event) => setCommissionOfferPercentage(event.target.value)}
                    className={inputClass}
                    inputMode="numeric"
                  />
                </div>

                <div className="sm:col-span-2 rounded-[22px] border border-white/10 bg-white/[0.04] p-4">
                  <label className="mb-3 block text-xs font-semibold uppercase tracking-[0.2em] text-white/38">Images up to 6</label>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    onChange={(event) => onPickImages(event.target.files)}
                    className="block w-full text-sm text-white/58 file:mr-3 file:rounded-2xl file:border-0 file:bg-gradient-to-r file:from-orange-500 file:to-orange-400 file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-white hover:file:opacity-90"
                  />
                  <p className="mt-3 text-xs text-white/44">
                    {images.length ? `${images.length} image(s) selected.` : 'Use bright, clean product photography for faster approval.'}
                  </p>
                </div>
              </div>

              <motion.button
                type="button"
                whileHover={reduceMotion ? undefined : { y: -1 }}
                whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                onClick={() => void submit()}
                disabled={submitting || stores.length === 0}
                className={[
                  'mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[20px] px-4 text-sm font-semibold text-white transition',
                  submitting || stores.length === 0
                    ? 'cursor-not-allowed bg-white/[0.08] text-white/45'
                    : 'bg-gradient-to-r from-orange-500 to-orange-400 shadow-[0_22px_48px_-26px_rgba(255,132,0,0.6)] hover:-translate-y-0.5',
                ].join(' ')}
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <PackagePlus className="h-4 w-4" />}
                {stores.length === 0 ? 'No stores available yet' : 'Submit product request'}
              </motion.button>
            </div>
          </section>

          <div className="space-y-6">
            <section className="freshiby-luxe-panel p-6">
              <div className="relative z-[1]">
                <div className="flex items-start gap-4">
                  <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-3xl border border-white/10 bg-white/[0.06]">
                    {user.image ? <Image src={user.image} alt={user.name} fill className="object-cover" sizes="64px" /> : <UserCircle2 className="h-10 w-10 text-white/52" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-emerald-200/76">Account profile</p>
                    <h2 className="mt-2 truncate text-2xl font-bold tracking-[-0.04em] text-white">{user.name}</h2>
                    <p className="mt-1 truncate text-sm text-white/50">{user.email}</p>
                  </div>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <StatCard label="Approved" value={String(stats.approvedRequests)} hint="Products already listed" />
                  <StatCard label="Selling" value={String(stats.sellingProducts)} hint="Products with earnings activity" />
                  <StatCard label="Pending" value={String(stats.pendingRequests)} hint="Waiting for store review" />
                  <StatCard label="Earnings" value={money(stats.totalEarnings)} hint="Lifetime seller share" />
                </div>
              </div>
            </section>

            <section className="freshiby-luxe-panel p-6">
              <div className="relative z-[1]">
                <div className="mb-4 flex items-center gap-2 text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-orange-200/76">
                  <Sparkles className="h-4 w-4" />
                  Marketplace pulse
                </div>
                <div className="space-y-3 text-sm text-white/58">
                  <div className="flex items-center justify-between rounded-[18px] border border-white/10 bg-white/[0.04] px-4 py-3">
                    <span>Connected stores</span>
                    <span className="font-semibold text-white">{stats.connectedStores}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-[18px] border border-white/10 bg-white/[0.04] px-4 py-3">
                    <span>Acceptance rate</span>
                    <span className="font-semibold text-white">{stats.requestAcceptanceRate}%</span>
                  </div>
                  <div className="flex items-center justify-between rounded-[18px] border border-white/10 bg-white/[0.04] px-4 py-3">
                    <span>Gross merchandise handled</span>
                    <span className="font-semibold text-white">{money(stats.grossRevenue)}</span>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>

        <div className="mt-8 grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
          <section className={panel}>
            <div className="relative z-[1]">
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-emerald-200/76">Requests</p>
                  <h2 className="mt-2 text-2xl font-bold tracking-[-0.04em] text-white">Negotiations and approvals</h2>
                </div>
                <span className="freshiby-luxe-chip text-xs font-semibold text-white/58">{stats.totalRequests} total requests</span>
              </div>

              <div className="space-y-4">
                {requests.length ? (
                  requests.map((request) => {
                    const counter = request.negotiation?.counterOfferPercent
                    const showCounter = request.status === 'pending' && typeof counter === 'number' && Number.isFinite(counter)
                    const accepted = Boolean(request.negotiation?.sellerAcceptedAt)

                    return (
                      <div key={request._id} className="rounded-[24px] border border-white/10 bg-white/[0.04] p-4 shadow-[0_20px_48px_-36px_rgba(0,0,0,0.72)]">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusPill status={request.status} />
                              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-white/38">
                                {request.storeName || 'Store'}
                              </span>
                            </div>
                            <p className="mt-3 truncate text-lg font-bold tracking-[-0.03em] text-white">
                              {request.productName || 'Product request'}
                            </p>
                            <p className="mt-2 text-sm text-white/50">
                              {money(Number(request.productPrice || 0))} / {request.productUnit || 'unit'} - Qty {request.availableQuantity || 0} - {request.commissionOfferPercent || 0}% commission
                            </p>
                            {safeText(request.pickupLocation?.address) ? (
                              <p className="mt-2 text-xs text-white/34">Pickup: {request.pickupLocation?.address}</p>
                            ) : null}
                          </div>

                          {request.status === 'pending' ? (
                            <button
                              type="button"
                              onClick={() => void actOnRequest(request._id, 'cancel')}
                              className="rounded-full border border-red-300/18 bg-red-400/8 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-red-100 transition hover:bg-red-400/12"
                            >
                              Cancel
                            </button>
                          ) : null}
                        </div>

                        {showCounter ? (
                          <div className="mt-4 rounded-[20px] border border-orange-300/16 bg-orange-400/8 px-4 py-4 text-sm text-orange-100">
                            <p className="font-semibold">Counter offer: {counter}% commission</p>
                            {request.negotiation?.counterMessage ? <p className="mt-2 text-orange-100/72">{request.negotiation.counterMessage}</p> : null}
                            {!accepted ? (
                              <button
                                type="button"
                                onClick={() => void actOnRequest(request._id, 'accept_counter')}
                                className="mt-4 rounded-full bg-gradient-to-r from-emerald-500 to-green-400 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-white shadow-[0_18px_36px_-20px_rgba(34,197,94,0.55)]"
                              >
                                Accept counter offer
                              </button>
                            ) : (
                              <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-300/16 bg-emerald-400/10 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-100">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Accepted
                              </span>
                            )}
                          </div>
                        ) : null}
                      </div>
                    )
                  })
                ) : (
                  <div className="rounded-[24px] border border-white/10 bg-white/[0.04] px-5 py-12 text-center text-sm text-white/48">
                    No seller requests yet. Your first product submission will appear here.
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="freshiby-luxe-panel p-6">
            <div className="relative z-[1]">
              <div className="mb-5 flex items-center gap-2 text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-orange-200/76">
                <Wallet className="h-4 w-4" />
                Recent earnings
              </div>
              <div className="space-y-3">
                {earnings.length ? (
                  earnings.slice(0, 6).map((earning) => (
                    <div key={earning._id} className="flex items-start justify-between gap-3 rounded-[20px] border border-white/10 bg-white/[0.04] px-4 py-4">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{earning.grocery?.name || 'Product'}</p>
                        <p className="mt-1 text-xs text-white/42">Status {safeText(earning.payoutStatus) || 'pending'}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-emerald-100">{money(typeof earning.sellerShare === 'number' ? earning.sellerShare : 0)}</p>
                        <p className="mt-1 text-xs text-white/38">Gross {money(typeof earning.itemTotal === 'number' ? earning.itemTotal : 0)}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-[22px] border border-white/10 bg-white/[0.04] px-5 py-12 text-center text-sm text-white/48">
                    Earnings will appear here once approved products start selling.
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}

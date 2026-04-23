'use client'

import React, { useState, useRef, useCallback, useEffect } from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Upload,
  Trash2,
  Image as ImageIcon,
  CheckCircle,
  AlertCircle,
  Loader2,
  ClipboardCheck,
  LayoutGrid,
  PlusCircle,
  Sparkles,
  Store,
  Handshake,
  ShieldAlert,
} from 'lucide-react'
import { DEFAULT_AUTH_BACKGROUND, notifyBackgroundUpdated } from '@/lib/backgroundConfig'
import AdminEarnings from '@/components/AdminEarnings'

function AdminDashboard({ activeSection }: { activeSection: string }) {
  const [currentBg, setCurrentBg] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // Fetch current background when background section is active
  useEffect(() => {
    if (activeSection !== 'background') return
    fetch('/api/site-settings?key=backgroundImageUrl')
      .then(res => res.json())
      .then(data => setCurrentBg(data.value ?? null))
      .catch(() => { })
  }, [activeSection])

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])

  const showToast = (type: 'success' | 'error', msg: string) => setToast({ type, msg })
  const getErrorMessage = (error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback

  const handleFileSelect = useCallback((f: File) => {
    if (!f.type.startsWith('image/')) {
      showToast('error', 'Please select an image file')
      return
    }
    if (f.size > 10 * 1024 * 1024) {
      showToast('error', 'Image must be under 10 MB')
      return
    }
    setFile(f)
    setPreview(URL.createObjectURL(f))
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const f = e.dataTransfer.files[0]
    if (f) handleFileSelect(f)
  }, [handleFileSelect])

  const handleUpload = async () => {
    if (!file) return
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch('/api/upload-bg', { method: 'POST', body: formData })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Upload failed')
      setCurrentBg(data.url)
      notifyBackgroundUpdated()
      setFile(null)
      setPreview(null)
      showToast('success', 'Background updated successfully!')
    } catch (error) {
      showToast('error', getErrorMessage(error, 'Upload failed'))
    } finally {
      setUploading(false)
    }
  }

  const handleRemove = async () => {
    setRemoving(true)
    try {
      const res = await fetch('/api/upload-bg', { method: 'DELETE' })
      if (!res.ok) throw new Error('Failed to remove')
      setCurrentBg(null)
      notifyBackgroundUpdated()
      showToast('success', 'Background removed — default gradient restored')
    } catch (error) {
      showToast('error', getErrorMessage(error, 'Remove failed'))
    } finally {
      setRemoving(false)
    }
  }

  const cancelPreview = () => {
    setFile(null)
    setPreview(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  // Show earnings dashboard
  if (activeSection === 'earnings') {
    return <AdminEarnings />
  }

  // Show different content based on active sidebar section
  if (activeSection !== 'background') {
    const cardBase =
      'group relative overflow-hidden rounded-[1.85rem] border border-white/35 bg-white/55 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl transition hover:-translate-y-1 hover:bg-emerald-100/55 dark:border-white/10 dark:bg-white/5 dark:hover:bg-emerald-400/10'
    const cardOverlay =
      'pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100'

    return (
      <div>
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="mb-10 max-w-3xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
            FRESHIBY Admin
          </p>
          <h1 className="mt-2 text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] text-[#052614] dark:text-white sm:text-[2.85rem]">
            Dashboard
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#335044] dark:text-white/60">
            Premium tooling for catalog ops, order fulfillment, and platform configuration.
          </p>
        </motion.div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <Link href="/admin/manage-orders" className={cardBase}>
            <div
              className={[
                cardOverlay,
                'bg-[radial-gradient(circle_at_20%_0%,rgba(16,185,129,0.22),transparent_55%),radial-gradient(circle_at_90%_70%,rgba(163,230,53,0.16),transparent_60%)]',
              ].join(' ')}
            />
            <div className="relative">
              <div className="grid h-12 w-12 place-items-center rounded-2xl border border-emerald-200 bg-emerald-500/12 text-emerald-700 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <h2 className="mt-5 text-lg font-extrabold tracking-[-0.02em] text-[#052614] dark:text-white">
                Manage Orders
              </h2>
              <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
                Update statuses, contact customers, and cancel orders with a premium workflow.
              </p>
              <div className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)]">
                Open
                <span aria-hidden>{'\u2192'}</span>
              </div>
            </div>
          </Link>

          <Link href="/admin/listings" className={cardBase}>
            <div
              className={[
                cardOverlay,
                'bg-[radial-gradient(circle_at_20%_0%,rgba(99,102,241,0.18),transparent_55%),radial-gradient(circle_at_90%_70%,rgba(16,185,129,0.14),transparent_60%)]',
              ].join(' ')}
            />
            <div className="relative">
              <div className="grid h-12 w-12 place-items-center rounded-2xl border border-emerald-200 bg-emerald-500/10 text-emerald-700 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
                <Handshake className="h-5 w-5" />
              </div>
              <h2 className="mt-5 text-lg font-extrabold tracking-[-0.02em] text-[#052614] dark:text-white">
                Listing Queue
              </h2>
              <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
                Submit fresh products through the current listing workflow and follow moderation-ready inventory.
              </p>
              <div className="mt-6 inline-flex items-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-5 py-2.5 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10">
                Open
                <span aria-hidden>{'\u2192'}</span>
              </div>
            </div>
          </Link>

          <Link href="/moderator" className={cardBase}>
            <div
              className={[
                cardOverlay,
                'bg-[radial-gradient(circle_at_20%_0%,rgba(245,158,11,0.20),transparent_55%),radial-gradient(circle_at_90%_70%,rgba(239,68,68,0.14),transparent_60%)]',
              ].join(' ')}
            />
            <div className="relative">
              <div className="grid h-12 w-12 place-items-center rounded-2xl border border-emerald-200 bg-emerald-500/10 text-emerald-700 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <h2 className="mt-5 text-lg font-extrabold tracking-[-0.02em] text-[#052614] dark:text-white">
                Marketplace Moderation
              </h2>
              <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
                Jump into the moderator console for approvals, reports, and platform trust controls.
              </p>
              <div className="mt-6 inline-flex items-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-5 py-2.5 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10">
                Open
                <span aria-hidden>{'\u2192'}</span>
              </div>
            </div>
          </Link>

          <Link href="/admin/add-grocery" className={cardBase}>
            <div
              className={[
                cardOverlay,
                'bg-[radial-gradient(circle_at_18%_0%,rgba(14,165,233,0.18),transparent_55%),radial-gradient(circle_at_92%_80%,rgba(16,185,129,0.14),transparent_62%)]',
              ].join(' ')}
            />
            <div className="relative">
              <div className="grid h-12 w-12 place-items-center rounded-2xl border border-emerald-200 bg-emerald-500/10 text-emerald-700 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
                <PlusCircle className="h-5 w-5" />
              </div>
              <h2 className="mt-5 text-lg font-extrabold tracking-[-0.02em] text-[#052614] dark:text-white">
                Add Grocery
              </h2>
              <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
                Upload new items, manage pricing, and keep the catalog fresh.
              </p>
              <div className="mt-6 inline-flex items-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-5 py-2.5 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10">
                Create item
                <span aria-hidden>{'\u2192'}</span>
              </div>
            </div>
          </Link>

          <Link href="/admin/manage-groceries" className={cardBase}>
            <div
              className={[
                cardOverlay,
                'bg-[radial-gradient(circle_at_18%_0%,rgba(16,185,129,0.18),transparent_55%),radial-gradient(circle_at_92%_80%,rgba(14,165,233,0.12),transparent_62%)]',
              ].join(' ')}
            />
            <div className="relative">
              <div className="grid h-12 w-12 place-items-center rounded-2xl border border-emerald-200 bg-emerald-500/10 text-emerald-700 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
                <LayoutGrid className="h-5 w-5" />
              </div>
              <h2 className="mt-5 text-lg font-extrabold tracking-[-0.02em] text-[#052614] dark:text-white">
                View & Edit Groceries
              </h2>
              <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
                Manage stock, discounts, visibility, and cleanup items quickly.
              </p>
              <div className="mt-6 inline-flex items-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-5 py-2.5 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10">
                Open
                <span aria-hidden>{'\u2192'}</span>
              </div>
            </div>
          </Link>

          <Link href="/admin/store-profile" className={cardBase}>
            <div
              className={[
                cardOverlay,
                'bg-[radial-gradient(circle_at_18%_0%,rgba(99,102,241,0.16),transparent_55%),radial-gradient(circle_at_92%_80%,rgba(14,165,233,0.12),transparent_62%)]',
              ].join(' ')}
            />
            <div className="relative">
              <div className="grid h-12 w-12 place-items-center rounded-2xl border border-emerald-200 bg-emerald-500/10 text-emerald-700 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
                <Store className="h-5 w-5" />
              </div>
              <h2 className="mt-5 text-lg font-extrabold tracking-[-0.02em] text-[#052614] dark:text-white">
                Store Profile
              </h2>
              <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
                Update your public store name, logo, address, and delivery radius.
              </p>
              <div className="mt-6 inline-flex items-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-5 py-2.5 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-emerald-400/10">
                Open
                <span aria-hidden>{'\u2192'}</span>
              </div>
            </div>
          </Link>

          <div className={cardBase}>
            <div
              className={[
                cardOverlay,
                'bg-[radial-gradient(circle_at_18%_0%,rgba(163,230,53,0.16),transparent_55%),radial-gradient(circle_at_92%_80%,rgba(16,185,129,0.14),transparent_62%)]',
              ].join(' ')}
            />
            <div className="relative">
              <div className="grid h-12 w-12 place-items-center rounded-2xl border border-emerald-200 bg-emerald-500/10 text-emerald-700 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
                <Sparkles className="h-5 w-5" />
              </div>
              <h2 className="mt-5 text-lg font-extrabold tracking-[-0.02em] text-[#052614] dark:text-white">
                Register Background
              </h2>
              <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
                Customize auth visuals. Open via the sidebar entry to manage backgrounds.
              </p>
              <div className="mt-6 inline-flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-500/10 px-5 py-2.5 text-sm font-semibold text-emerald-800 shadow-sm backdrop-blur dark:border-emerald-400/20 dark:text-emerald-200">
                Open from sidebar
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl">
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="mb-8 max-w-xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
          FRESHIBY Admin
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white sm:text-4xl">
          Register Background
        </h1>
        <p className="mt-3 text-sm leading-7 text-[#335044] dark:text-white/60">
          Upload an image used on Sign In, Register, and Welcome pages.
        </p>
      </motion.div>

        {/* Current Background Preview */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mb-6 overflow-hidden rounded-[1.9rem] border border-white/35 bg-white/55 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5"
        >
          <div className="p-6 sm:p-7">
            <h2 className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#335044] dark:text-white/60">
              <ImageIcon size={16} /> Current Background
            </h2>

            {currentBg ? (
              <div className="relative h-48 overflow-hidden rounded-[1.65rem] border border-white/55 bg-white/40 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 sm:h-56">
                <img
                  src={currentBg}
                  alt="Current background"
                  className="w-full h-full object-cover"
                />
                {/* Overlay with remove button */}
                <div className="absolute inset-0 bg-black/0 hover:bg-black/40 transition-colors duration-300 flex items-center justify-center group">
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={handleRemove}
                    disabled={removing}
                    className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center gap-2 px-4 py-2.5 bg-red-500/90 hover:bg-red-600 text-white text-sm font-medium rounded-xl backdrop-blur-sm disabled:opacity-50"
                  >
                    {removing ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                    {removing ? 'Removing...' : 'Remove Background'}
                  </motion.button>
                </div>
              </div>
            ) : (
              <div
                className="flex h-48 flex-col items-center justify-center rounded-[1.65rem] border border-white/55 shadow-sm dark:border-white/10 sm:h-56"
                style={{
                  background: DEFAULT_AUTH_BACKGROUND
                }}
              >
                <span className="text-white/70 text-sm font-medium">Default Gradient</span>
                <span className="text-white/40 text-xs mt-1">No custom image set</span>
              </div>
            )}
          </div>
        </motion.div>

        {/* Upload Area */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="overflow-hidden rounded-[1.9rem] border border-white/35 bg-white/55 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5"
        >
          <div className="p-6 sm:p-7">
            <h2 className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#335044] dark:text-white/60">
              <Upload size={16} /> Upload New Background
            </h2>

            {/* Drop zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileRef.current?.click()}
              className={[
                'group relative cursor-pointer rounded-[1.65rem] border-2 border-dashed p-8 text-center shadow-sm backdrop-blur transition-all duration-300',
                dragOver
                  ? 'border-emerald-400/80 bg-emerald-100/70 dark:border-emerald-300/40 dark:bg-emerald-400/10'
                  : 'border-white/55 bg-white/50 hover:-translate-y-0.5 hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:hover:bg-emerald-400/10',
              ].join(' ')}
            >
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) handleFileSelect(f)
                }}
              />
              <Upload size={28} className="mx-auto mb-3 text-emerald-700/70 dark:text-emerald-200/70" />
              <p className="text-sm font-medium text-[#335044] dark:text-white/70">
                <span className="font-semibold text-emerald-700 dark:text-emerald-200">Click to upload</span> or drag & drop
              </p>
              <p className="mt-1 text-[11px] text-[#6b8176] dark:text-white/45">PNG, JPG, WebP — max 10 MB</p>
            </div>

            {/* Preview & Upload Button */}
            <AnimatePresence>
              {preview && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-4 overflow-hidden"
                >
                  <div className="mb-3 h-40 overflow-hidden rounded-[1.65rem] border border-white/55 bg-white/40 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                    <img src={preview} alt="Preview" className="w-full h-full object-cover" />
                  </div>
                  <div className="flex gap-3">
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={handleUpload}
                      disabled={uploading}
                      className="flex-1 flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 py-2.5 text-sm font-semibold text-white shadow-[0_20px_44px_-26px_rgba(16,185,129,0.65)] transition-all hover:-translate-y-0.5 hover:shadow-[0_28px_62px_-32px_rgba(16,185,129,0.75)] disabled:opacity-60"
                    >
                      {uploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                      {uploading ? 'Uploading...' : 'Set as Background'}
                    </motion.button>
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={cancelPreview}
                      className="rounded-2xl border border-white/55 bg-white/60 px-4 py-2.5 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white/80 dark:hover:bg-emerald-400/10"
                    >
                      Cancel
                    </motion.button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className={[
              'fixed bottom-6 right-6 z-50 flex max-w-sm items-start gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-[0_20px_70px_-44px_rgba(7,26,19,0.55)] backdrop-blur-2xl',
              toast.type === 'success'
                ? 'border-emerald-200 bg-white/70 text-emerald-900 dark:border-emerald-400/20 dark:bg-[#0b1110]/85 dark:text-emerald-100'
                : 'border-red-200 bg-white/70 text-red-800 dark:border-red-400/20 dark:bg-[#0b1110]/85 dark:text-red-200',
            ].join(' ')}
          >
            {toast.type === 'success' ? (
              <CheckCircle size={16} className="mt-0.5 text-emerald-600 dark:text-emerald-300" />
            ) : (
              <AlertCircle size={16} className="mt-0.5 text-red-600 dark:text-red-300" />
            )}
            <span className="leading-6">{toast.msg}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default AdminDashboard


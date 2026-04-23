'use client'

import { useCallback, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Percent, Save, RotateCcw, Loader2, AlertTriangle, Check } from 'lucide-react'
import toast from 'react-hot-toast'

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

type CategoryRate = {
  category: string
  baseRate: number
  goldSellerRate: number
  silverSellerRate: number
}

type RateChanges = Record<string, Partial<Omit<CategoryRate, 'category'>>>

/**
 * CommissionEditor — SuperAdmin inline-editable commission rate table.
 * Each category can have different base, gold-seller, and silver-seller rates.
 * Changes are staged in local state and saved in a single API call.
 */
export default function CommissionEditor() {
  const [rates, setRates] = useState<CategoryRate[]>([])
  const [changes, setChanges] = useState<RateChanges>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const loadRates = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/superadmin/settings', { credentials: 'include' })
      if (!res.ok) throw new Error('Failed to load')
      const data = await res.json()

      // Settings may store commissionRates as an array or object
      const rawRates: CategoryRate[] = data.settings?.commissionRates || data.commissionRates || []

      // If no rates exist yet, populate with defaults
      if (rawRates.length === 0) {
        const defaultCategories = [
          'Fruits & Vegetables', 'Dairy & Eggs', 'Snacks & Beverages',
          'Staples & Grains', 'Meat & Seafood', 'Personal Care',
          'Household', 'Baby Products', 'Bakery',
        ]
        setRates(
          defaultCategories.map((category) => ({
            category,
            baseRate: 12,
            goldSellerRate: 8,
            silverSellerRate: 10,
          })),
        )
      } else {
        setRates(rawRates)
      }
      setChanges({})
    } catch {
      toast.error('Failed to load commission rates')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadRates()
  }, [loadRates])

  const updateField = (category: string, field: keyof Omit<CategoryRate, 'category'>, value: number) => {
    const clamped = Math.min(50, Math.max(0, value))
    setChanges((prev) => ({
      ...prev,
      [category]: { ...prev[category], [field]: clamped },
    }))
  }

  const getEffective = (rate: CategoryRate): CategoryRate => {
    const overrides = changes[rate.category]
    if (!overrides) return rate
    return {
      ...rate,
      ...overrides,
    }
  }

  const hasChanges = Object.keys(changes).length > 0

  const handleSave = async () => {
    if (!hasChanges) return
    setSaving(true)
    try {
      const updatedRates = rates.map((rate) => getEffective(rate))
      const res = await fetch('/api/superadmin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ commissionRates: updatedRates }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.message || 'Save failed')
      }
      toast.success('Commission rates updated successfully')
      setRates(updatedRates)
      setChanges({})
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const handleReset = () => {
    setChanges({})
    toast('Changes discarded', { icon: '↩️' })
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-7 w-7 animate-spin text-amber-500/60" />
      </div>
    )
  }

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 shadow-[0_12px_24px_-10px_rgba(245,158,11,0.4)]">
            <Percent className="h-5 w-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-[#052614] dark:text-white">Commission Rates</h3>
            <p className="text-[11px] text-[#6b8176] dark:text-white/40">
              Per-category commission applied to every order
            </p>
          </div>
        </div>

        {/* Save/Reset */}
        <AnimatePresence>
          {hasChanges && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="flex items-center gap-2"
            >
              <button
                onClick={handleReset}
                className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-[#6b8176] transition hover:bg-white/20 dark:text-white/50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Discard
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 px-4 py-2 text-xs font-bold text-white shadow-[0_10px_24px_-10px_rgba(34,197,94,0.45)] transition hover:-translate-y-0.5 disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save Changes
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Unsaved warning */}
      <AnimatePresence>
        {hasChanges && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-2 rounded-2xl border border-amber-200/40 bg-amber-50/60 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-500/15 dark:bg-amber-500/10 dark:text-amber-200"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            You have unsaved changes to {Object.keys(changes).length} category rate{Object.keys(changes).length > 1 ? 's' : ''}.
          </motion.div>
        )}
      </AnimatePresence>

      {/* Rate Table */}
      <div className={`${cardClass} overflow-hidden !p-0`}>
        {/* Table header */}
        <div className="grid grid-cols-4 gap-4 border-b border-black/5 bg-black/3 px-5 py-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#6b8176] dark:border-white/6 dark:bg-white/3 dark:text-white/35">
          <span>Category</span>
          <span className="text-center">Base Rate</span>
          <span className="text-center">Gold Seller</span>
          <span className="text-center">Silver Seller</span>
        </div>

        {/* Table rows */}
        {rates.map((rate, i) => {
          const effective = getEffective(rate)
          const modified = Boolean(changes[rate.category])
          return (
            <motion.div
              key={rate.category}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: i * 0.02 }}
              className={`grid grid-cols-4 items-center gap-4 border-b border-black/5 px-5 py-3 transition dark:border-white/5 ${
                modified
                  ? 'bg-amber-50/40 dark:bg-amber-500/5'
                  : i % 2 === 0
                    ? 'bg-transparent'
                    : 'bg-black/[0.015] dark:bg-white/[0.015]'
              }`}
            >
              <div className="flex items-center gap-2">
                {modified && (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.4)]" />
                )}
                <span className="text-xs font-semibold text-[#052614] dark:text-white">
                  {rate.category}
                </span>
              </div>

              {/* Base Rate */}
              <div className="flex justify-center">
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={effective.baseRate}
                    onChange={(e) => updateField(rate.category, 'baseRate', parseFloat(e.target.value) || 0)}
                    className="w-16 rounded-xl border border-black/10 bg-white/80 px-2 py-1.5 text-center text-xs font-bold text-[#052614] outline-none transition focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 dark:border-white/10 dark:bg-white/5 dark:text-white"
                  />
                  <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px] text-[#6b8176] dark:text-white/30">
                    %
                  </span>
                </div>
              </div>

              {/* Gold Rate */}
              <div className="flex justify-center">
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={effective.goldSellerRate}
                    onChange={(e) => updateField(rate.category, 'goldSellerRate', parseFloat(e.target.value) || 0)}
                    className="w-16 rounded-xl border border-amber-200/40 bg-amber-50/40 px-2 py-1.5 text-center text-xs font-bold text-amber-800 outline-none transition focus:border-amber-500 focus:ring-1 focus:ring-amber-500/30 dark:border-amber-500/15 dark:bg-amber-500/5 dark:text-amber-200"
                  />
                  <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px] text-amber-500/50">
                    %
                  </span>
                </div>
              </div>

              {/* Silver Rate */}
              <div className="flex justify-center">
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={effective.silverSellerRate}
                    onChange={(e) => updateField(rate.category, 'silverSellerRate', parseFloat(e.target.value) || 0)}
                    className="w-16 rounded-xl border border-gray-200/40 bg-gray-50/40 px-2 py-1.5 text-center text-xs font-bold text-gray-700 outline-none transition focus:border-gray-500 focus:ring-1 focus:ring-gray-500/30 dark:border-white/10 dark:bg-white/4 dark:text-white/70"
                  />
                  <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px] text-gray-400/50">
                    %
                  </span>
                </div>
              </div>
            </motion.div>
          )
        })}
      </div>

      {/* Footer note */}
      <p className="text-[10px] text-[#6b8176] dark:text-white/30">
        Commission rates are applied at order settlement. Gold sellers (50+ orders, 4.5+ rating) and Silver sellers (20+ orders) receive discounted rates.
        Changes take effect immediately for new orders after saving.
      </p>
    </motion.div>
  )
}

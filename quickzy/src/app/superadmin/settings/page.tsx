'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Settings, Loader2, Save, RotateCcw } from 'lucide-react'
import toast from 'react-hot-toast'
import CommissionEditor from '@/components/superadmin/CommissionEditor'

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(119,26,19,0.35)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

type SettingsGroup = {
  label: string
  keys: Array<{ key: string; label: string; type: 'number' | 'boolean' | 'text' }>
}

const GROUPS: SettingsGroup[] = [
  {
    label: 'Commission Rates (%)',
    keys: [
      { key: 'commission.default', label: 'Default Commission', type: 'number' },
      { key: 'commission.fruits_vegetables', label: 'Fruits & Vegetables', type: 'number' },
      { key: 'commission.dairy', label: 'Dairy', type: 'number' },
      { key: 'commission.snacks', label: 'Snacks', type: 'number' },
    ],
  },
  {
    label: 'Reward Credits',
    keys: [
      { key: 'reward.credit_per_fulfill', label: 'Credits per Fulfillment', type: 'number' },
      { key: 'reward.credit_cap', label: 'Monthly Credit Cap', type: 'number' },
    ],
  },
  {
    label: 'Demand Engine',
    keys: [
      { key: 'demand.threshold_upvotes', label: 'Upvote Threshold for Notification', type: 'number' },
      { key: 'demand.engine_enabled', label: 'Engine Enabled', type: 'boolean' },
    ],
  },
  {
    label: 'Pro Subscription',
    keys: [
      { key: 'pro.monthly_price', label: 'Monthly Price (₹)', type: 'number' },
      { key: 'pro.credit_multiplier', label: 'Credit Multiplier', type: 'number' },
    ],
  },
  {
    label: 'Demand Boost',
    keys: [
      { key: 'boost.min_daily_budget', label: 'Min Daily Budget (₹)', type: 'number' },
      { key: 'boost.max_daily_budget', label: 'Max Daily Budget (₹)', type: 'number' },
    ],
  },
  {
    label: 'Platform',
    keys: [
      { key: 'platform.maintenance_mode', label: 'Maintenance Mode', type: 'boolean' },
      { key: 'platform.tnc_version', label: 'T&C Version', type: 'text' },
      { key: 'platform.tnc_effective_date', label: 'T&C Effective Date', type: 'text' },
      { key: 'platform.privacy_version', label: 'Privacy Policy Version', type: 'text' },
    ],
  },
]

export default function SettingsPage() {
  const [settings, setSettings] = useState<Record<string, string>>({})
  const [original, setOriginal] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetch('/api/superadmin/settings', { credentials: 'include' })
      .then((r) => r.json())
      .then((data) => {
        setSettings(data.settings || {})
        setOriginal(data.settings || {})
      })
      .catch(() => toast.error('Failed to load settings'))
      .finally(() => setLoading(false))
  }, [])

  const hasChanges = JSON.stringify(settings) !== JSON.stringify(original)

  const handleSave = async () => {
    // Only send changed values
    const changed: Record<string, string> = {}
    for (const [key, value] of Object.entries(settings)) {
      if (original[key] !== value) {
        changed[key] = value
      }
    }
    if (Object.keys(changed).length === 0) return

    setSaving(true)
    try {
      const res = await fetch('/api/superadmin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ settings: changed }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message)
      toast.success(`Saved ${data.updates?.length || 0} settings!`)
      setOriginal({ ...settings })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-red-400" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 pb-16 sm:px-6">
      <motion.header
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-end justify-between"
      >
        <div>
          <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-[#2e0a0a] dark:text-white">Platform Settings</h1>
          <p className="mt-2 text-sm text-[#6b3a3a] dark:text-white/60">Commission rates, reward values, demand thresholds, and more.</p>
        </div>
        {hasChanges && (
          <div className="flex gap-2">
            <button
              onClick={() => setSettings({ ...original })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 px-4 py-2 text-sm font-semibold text-[#6b3a3a] transition hover:bg-white/80 dark:border-white/10 dark:text-white/60"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-red-500 to-rose-600 px-5 py-2 text-sm font-semibold text-white shadow-[0_12px_30px_-18px_rgba(220,38,38,0.5)] transition hover:-translate-y-0.5"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Changes
            </button>
          </div>
        )}
      </motion.header>

      {GROUPS.map((group) => (
        <motion.div
          key={group.label}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className={cardClass}
        >
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-[#2e0a0a] dark:text-white">
            <Settings className="h-4 w-4 text-red-400" />
            {group.label}
          </h2>
          <div className="space-y-3">
            {group.keys.map(({ key, label, type }) => (
              <div key={key} className="flex items-center justify-between gap-4">
                <label className="text-sm font-medium text-[#4a2020] dark:text-white/70">{label}</label>
                {type === 'boolean' ? (
                  <button
                    onClick={() =>
                      setSettings((s) => ({
                        ...s,
                        [key]: s[key] === 'true' ? 'false' : 'true',
                      }))
                    }
                    className={`relative h-7 w-12 rounded-full transition-colors ${settings[key] === 'true' ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-white/20'}`}
                  >
                    <span
                      className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${settings[key] === 'true' ? 'translate-x-5' : ''}`}
                    />
                  </button>
                ) : (
                  <input
                    type={type === 'number' ? 'number' : 'text'}
                    value={settings[key] ?? ''}
                    onChange={(e) => setSettings((s) => ({ ...s, [key]: e.target.value }))}
                    className={`w-32 rounded-xl border border-white/30 bg-white/70 px-3 py-2 text-right text-sm font-semibold text-[#2e0a0a] dark:border-white/10 dark:bg-white/5 dark:text-white ${
                      settings[key] !== original[key] ? 'ring-2 ring-amber-400/40' : ''
                    }`}
                  />
                )}
              </div>
            ))}
          </div>
        </motion.div>
      ))}

      {/* Per-Category Commission Rate Editor */}
      <CommissionEditor />
    </div>
  )
}

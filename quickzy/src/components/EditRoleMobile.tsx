'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { motion } from 'framer-motion'
import { ArrowRight, Bike, Shield, Store, User } from 'lucide-react'

const ROLE_DESTINATIONS = {
  user: '/dashboard',
  admin: '/admin',
  deliveryboy: '/delivery',
  moderator: '/moderator',
} as const

const ROLE_OPTIONS = [
  {
    id: 'user',
    label: 'Shopper',
    description: 'Browse, order, and use FreshPulse.',
    icon: User,
  },
  {
    id: 'admin',
    label: 'Store Admin',
    description: 'Manage catalog, orders, and listings.',
    icon: Store,
  },
  {
    id: 'deliveryboy',
    label: 'Delivery Partner',
    description: 'Accept assignments and track earnings.',
    icon: Bike,
  },
  {
    id: 'moderator',
    label: 'Platform Moderator',
    description: 'Review listings and demand reports.',
    icon: Shield,
  },
] as const

type RoleCardId = (typeof ROLE_OPTIONS)[number]['id']

export default function EditRoleMobile() {
  const router = useRouter()
  const { update } = useSession()
  const [selectedRole, setSelectedRole] = useState<RoleCardId | ''>('')
  const [mobile, setMobile] = useState('')
  const [saving, setSaving] = useState(false)

  const selectedRoleCard = useMemo(
    () => ROLE_OPTIONS.find((option) => option.id === selectedRole),
    [selectedRole],
  )

  const launchHref = selectedRole ? ROLE_DESTINATIONS[selectedRole] : '/dashboard'

  const handleEdit = async () => {
    if (!selectedRole || mobile.length !== 10 || saving) return

    try {
      setSaving(true)
      await axios.post('/api/user/edit-role-mobile', {
        role: selectedRole,
        mobile,
      })
      await update({ role: selectedRole })
      router.push(launchHref)
    } catch (error) {
      console.error(error)
      toast.error('Unable to switch role right now.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(16,185,129,0.10),transparent_24%),radial-gradient(circle_at_top_right,rgba(251,191,36,0.12),transparent_22%),linear-gradient(180deg,#07110d_0%,#0a1410_100%)] px-4 py-10 text-white sm:px-6">
      <div className="mx-auto max-w-3xl">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          className="overflow-hidden rounded-[2.25rem] border border-white/10 bg-[linear-gradient(180deg,rgba(10,18,14,0.9),rgba(9,17,13,0.82))] shadow-[0_45px_120px_-60px_rgba(0,0,0,0.82)] backdrop-blur-2xl"
        >
          <div className="border-b border-white/8 px-6 py-7 sm:px-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-100/74">
              Freshiby Access
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-[-0.05em] text-white sm:text-[3.25rem]">
              Choose your role.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-7 text-white/58">
              Pick the workspace you want to open, confirm your mobile number, and continue.
            </p>
          </div>

          <div className="space-y-6 px-6 py-7 sm:px-8">
            <div className="grid gap-3 sm:grid-cols-2">
              {ROLE_OPTIONS.map((role) => {
                const Icon = role.icon
                const isSelected = selectedRole === role.id

                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => setSelectedRole(role.id)}
                    className={`rounded-[1.6rem] border px-4 py-4 text-left transition ${
                      isSelected
                        ? 'border-emerald-300/28 bg-white/[0.10] shadow-[0_24px_60px_-34px_rgba(16,185,129,0.42)]'
                        : 'border-white/10 bg-white/[0.04] hover:border-white/18 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`grid h-11 w-11 place-items-center rounded-[1rem] ${
                          isSelected
                            ? 'bg-gradient-to-br from-emerald-300 to-amber-200 text-[#07110d]'
                            : 'bg-white/[0.06] text-white/76'
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-lg font-semibold tracking-[-0.03em] text-white">{role.label}</p>
                        <p className="mt-1 text-sm text-white/52">{role.description}</p>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>

            <div className="rounded-[1.75rem] border border-white/10 bg-white/[0.04] p-5">
              <label
                htmlFor="mobile"
                className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/42"
              >
                Mobile number
              </label>
              <input
                id="mobile"
                type="tel"
                value={mobile}
                onChange={(event) => setMobile(event.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="9876543210"
                className="mt-3 w-full rounded-[1.25rem] border border-white/10 bg-[#101b16] px-4 py-3.5 text-base text-white outline-none transition placeholder:text-white/24 focus:border-emerald-300/35 focus:ring-2 focus:ring-emerald-400/18"
              />
              <p className="mt-3 text-xs leading-6 text-white/42">
                This is used for delivery updates, payout support, and account verification.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-white/50">
                {selectedRoleCard ? `${selectedRoleCard.label} will open next.` : 'Select a role to continue.'}
              </div>

              <button
                type="button"
                disabled={!selectedRole || mobile.length !== 10 || saving}
                onClick={handleEdit}
                className={`inline-flex h-14 items-center justify-center gap-2 rounded-[1.25rem] px-5 py-3 text-sm font-semibold transition ${
                  selectedRole && mobile.length === 10 && !saving
                    ? 'bg-gradient-to-r from-orange-500 to-amber-400 text-white shadow-[0_24px_50px_-30px_rgba(255,132,0,0.62)] hover:-translate-y-0.5'
                    : 'cursor-not-allowed bg-white/[0.08] text-white/34'
                }`}
              >
                {saving ? 'Opening workspace...' : 'Continue'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  )
}

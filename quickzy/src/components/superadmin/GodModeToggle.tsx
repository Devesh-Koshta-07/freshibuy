'use client'

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Eye,
  EyeOff,
  Loader2,
  Shield,
  Timer,
  User,
  UserCheck,
  Truck,
  ShieldAlert,
  Store,
} from 'lucide-react'
import toast from 'react-hot-toast'

type ViewRole = 'superadmin' | 'admin' | 'moderator' | 'deliveryboy' | 'user'

const ROLES: { value: ViewRole; label: string; icon: React.ElementType; desc: string }[] = [
  { value: 'superadmin', label: 'Super Admin', icon: ShieldAlert, desc: 'Full platform control' },
  { value: 'admin', label: 'Store Owner', icon: Store, desc: 'Store dashboard & listings' },
  { value: 'moderator', label: 'Moderator', icon: Shield, desc: 'Listing review queue' },
  { value: 'deliveryboy', label: 'Delivery Partner', icon: Truck, desc: 'Delivery & earnings view' },
  { value: 'user', label: 'Customer', icon: User, desc: 'Browse & demand feed' },
]

export default function GodModeToggle() {
  const [open, setOpen] = useState(false)
  const [currentView, setCurrentView] = useState<ViewRole>('superadmin')
  const [switching, setSwitching] = useState(false)
  const [expiresAt, setExpiresAt] = useState<number | null>(null)
  const [timeLeft, setTimeLeft] = useState('')

  // Countdown timer for impersonation TTL
  useEffect(() => {
    if (!expiresAt) {
      setTimeLeft('')
      return
    }
    const tick = () => {
      const remaining = Math.max(0, expiresAt - Date.now())
      if (remaining === 0) {
        setExpiresAt(null)
        setCurrentView('superadmin')
        toast('God Mode session expired', { icon: '⏰' })
        return
      }
      const mins = Math.floor(remaining / 60000)
      const secs = Math.floor((remaining % 60000) / 1000)
      setTimeLeft(`${mins}:${secs.toString().padStart(2, '0')}`)
    }
    tick()
    const interval = setInterval(tick, 1000)
    return () => clearInterval(interval)
  }, [expiresAt])

  const switchRole = useCallback(
    async (role: ViewRole) => {
      if (role === currentView) return
      setSwitching(true)
      try {
        const res = await fetch('/api/superadmin/toggle-role-view', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ targetRole: role }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.message || 'Failed to switch view')

        setCurrentView(role)
        if (role !== 'superadmin') {
          // 30-minute TTL
          setExpiresAt(Date.now() + 30 * 60 * 1000)
          toast.success(`Now viewing as: ${ROLES.find((r) => r.value === role)?.label}`)
        } else {
          setExpiresAt(null)
          toast.success('Returned to Super Admin view')
        }
        setOpen(false)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Switch failed')
      } finally {
        setSwitching(false)
      }
    },
    [currentView],
  )

  const isImpersonating = currentView !== 'superadmin'
  const activeRole = ROLES.find((r) => r.value === currentView)

  return (
    <>
      {/* Impersonation Banner */}
      <AnimatePresence>
        {isImpersonating && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="flex items-center justify-between gap-3 border-b border-amber-500/20 bg-amber-500/10 px-4 py-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-amber-700 dark:text-amber-300">
                <Eye className="h-3.5 w-3.5" />
                <span>
                  God Mode: Viewing as{' '}
                  <span className="font-bold">{activeRole?.label}</span>
                </span>
                {timeLeft && (
                  <span className="ml-2 flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] tabular-nums">
                    <Timer className="h-3 w-3" />
                    {timeLeft}
                  </span>
                )}
              </div>
              <button
                onClick={() => void switchRole('superadmin')}
                className="flex items-center gap-1 rounded-lg bg-amber-500/15 px-3 py-1.5 font-semibold text-amber-700 transition hover:bg-amber-500/25 dark:text-amber-300"
              >
                <EyeOff className="h-3 w-3" />
                Exit God Mode
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toggle Button (FAB) */}
      <div className="fixed bottom-6 right-6 z-50">
        <motion.button
          onClick={() => setOpen(!open)}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          className={`flex h-14 w-14 items-center justify-center rounded-full shadow-[0_18px_40px_-20px_rgba(0,0,0,0.4)] transition ${
            isImpersonating
              ? 'bg-gradient-to-br from-amber-500 to-orange-600'
              : 'bg-gradient-to-br from-red-600 to-rose-700'
          }`}
        >
          {isImpersonating ? (
            <Eye className="h-6 w-6 text-white" />
          ) : (
            <UserCheck className="h-6 w-6 text-white" />
          )}
        </motion.button>

        {/* Dropdown Panel */}
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className="absolute bottom-[72px] right-0 w-72 overflow-hidden rounded-2xl border border-white/15 bg-[#0f1a14] shadow-[0_32px_80px_-24px_rgba(0,0,0,0.6)] backdrop-blur-xl"
            >
              <div className="border-b border-white/10 px-4 py-3">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/40">
                  God Mode — Role Impersonation
                </p>
                <p className="mt-1 text-[10px] text-white/25">
                  View platform as another role. 30-minute sessions.
                </p>
              </div>

              <div className="p-2">
                {ROLES.map((role) => {
                  const Icon = role.icon
                  const isActive = currentView === role.value
                  return (
                    <button
                      key={role.value}
                      onClick={() => void switchRole(role.value)}
                      disabled={switching}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                        isActive
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'text-white/60 hover:bg-white/5 hover:text-white/80'
                      }`}
                    >
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          isActive ? 'bg-emerald-500/20' : 'bg-white/5'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold">{role.label}</p>
                        <p className="text-[10px] text-white/30">{role.desc}</p>
                      </div>
                      {isActive && (
                        <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      )}
                    </button>
                  )
                })}
              </div>

              {switching && (
                <div className="flex items-center justify-center border-t border-white/10 px-4 py-3">
                  <Loader2 className="h-4 w-4 animate-spin text-white/40" />
                  <span className="ml-2 text-xs text-white/40">Switching...</span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  )
}

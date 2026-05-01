'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { BarChart3, DollarSign, Hexagon, LayoutDashboard, LogOut, Settings, Shield, Store, Users } from 'lucide-react'
import { signOut } from 'next-auth/react'

import type { IUser } from '@/redux/userSlice'

const navItems = [
  { href: '/superadmin', label: 'Overview', icon: LayoutDashboard, description: 'Platform pulse' },
  { href: '/superadmin/ledger', label: 'Ledger', icon: DollarSign, description: 'Escrow and commission' },
  { href: '/superadmin/stores', label: 'Stores', icon: Store, description: 'Seller control layer' },
  { href: '/superadmin/users', label: 'Users', icon: Users, description: 'Wallets and trust' },
  { href: '/superadmin/demand-graph', label: 'Demand Graph', icon: BarChart3, description: 'Intent intelligence' },
  { href: '/superadmin/pulse', label: 'PULSE Network', icon: Hexagon, description: 'Living commerce engine' },
  { href: '/superadmin/settings', label: 'Settings', icon: Settings, description: 'Rates and switches' },
]

export default function SuperAdminShell({
  user,
  children,
}: {
  user: IUser
  children: ReactNode
}) {
  const pathname = usePathname()

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(239,68,68,0.16),transparent_18%),radial-gradient(circle_at_bottom_right,rgba(251,191,36,0.08),transparent_28%),linear-gradient(180deg,#120809_0%,#160c0d_48%,#0e0708_100%)] text-white">
      <div className="mx-auto grid min-h-screen max-w-[1600px] gap-6 px-4 py-4 lg:grid-cols-[280px_minmax(0,1fr)] lg:px-6 lg:py-6">
        <aside className="overflow-hidden rounded-[2rem] border border-white/10 bg-white/[0.04] shadow-[0_40px_90px_-55px_rgba(0,0,0,0.72)] backdrop-blur-2xl">
          <div className="border-b border-white/10 p-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-red-400/20 bg-red-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.24em] text-red-200">
              <Shield className="h-3.5 w-3.5" />
              Platform Owner
            </div>
            <h1 className="mt-4 text-2xl font-black tracking-[-0.05em] text-white">FRESHIBY</h1>
            <p className="mt-2 text-sm leading-6 text-white/55">
              Full-command access across capital, compliance, demand intelligence, and store governance.
            </p>
          </div>

          <nav className="space-y-2 p-4">
            {navItems.map((item) => {
              const isActive = pathname === item.href
              const Icon = item.icon

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`block rounded-[1.4rem] border px-4 py-3 transition ${
                    isActive
                      ? 'border-red-300/20 bg-gradient-to-r from-red-500/16 to-orange-400/12 shadow-[0_20px_40px_-28px_rgba(239,68,68,0.65)]'
                      : 'border-transparent bg-white/[0.02] hover:border-white/10 hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                      isActive ? 'bg-gradient-to-br from-red-500 to-orange-500' : 'bg-white/8'
                    }`}>
                      <Icon className="h-4.5 w-4.5 text-white" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">{item.label}</p>
                      <p className="mt-1 text-xs leading-5 text-white/42">{item.description}</p>
                    </div>
                  </div>
                </Link>
              )
            })}
          </nav>

          <div className="border-t border-white/10 p-4">
            <div className="rounded-[1.5rem] border border-white/10 bg-black/20 p-4">
              <div className="flex items-center gap-3">
                <div className="relative h-12 w-12 overflow-hidden rounded-2xl border border-white/10 bg-white/10">
                  {user.image ? (
                    <Image src={user.image} alt={user.name} fill className="object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-lg font-bold text-white">
                      {user.name?.slice(0, 1)?.toUpperCase() || 'S'}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{user.name}</p>
                  <p className="truncate text-xs text-white/45">{user.email}</p>
                </div>
              </div>

              <button
                onClick={() => signOut({ callbackUrl: '/signin' })}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-red-400/15 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-100 transition hover:bg-red-500/16"
              >
                <LogOut className="h-4 w-4" />
                Secure Log Out
              </button>
            </div>
          </div>
        </aside>

        <div className="min-w-0">
          <motion.header
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="overflow-hidden rounded-[2rem] border border-white/10 bg-white/[0.04] px-5 py-5 shadow-[0_30px_80px_-54px_rgba(0,0,0,0.6)] backdrop-blur-2xl"
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-red-200/80">
                  Super Admin Console
                </p>
                <h2 className="mt-2 text-3xl font-black tracking-[-0.05em] text-white">
                  Control the marketplace, not just a store.
                </h2>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-white/52">
                  This layer owns the money rails, role approvals, demand intelligence, and platform policy.
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <div className="rounded-[1.2rem] border border-white/10 bg-black/20 px-4 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-white/38">Mode</p>
                  <p className="mt-1 text-sm font-semibold text-white">Platform-wide</p>
                </div>
                <div className="rounded-[1.2rem] border border-white/10 bg-black/20 px-4 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-white/38">Role</p>
                  <p className="mt-1 text-sm font-semibold text-white">God-mode</p>
                </div>
                <div className="rounded-[1.2rem] border border-white/10 bg-black/20 px-4 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-white/38">Surface</p>
                  <p className="mt-1 text-sm font-semibold text-white">Demand-first commerce</p>
                </div>
              </div>
            </div>
          </motion.header>

          <main className="pt-6">{children}</main>
        </div>
      </div>
    </div>
  )
}

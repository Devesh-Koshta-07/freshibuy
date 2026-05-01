'use client'

import { useSession } from 'next-auth/react'
import Link from 'next/link'
import { ArrowLeft, Lock } from 'lucide-react'
import Nav from '@/components/Nav'
import SellerBidDashboard from '@/components/SellerBidDashboard'

export default function BidsPage() {
  const { data: session } = useSession()
  const navUser = session?.user ? { ...session.user, _id: session.user.id, role: session.user.role as any } : null
  const isSeller = session?.user?.role === 'admin' || session?.user?.role === 'superadmin'

  return (
    <div className="min-h-screen bg-[var(--freshiby-bg)]">
      <Nav user={navUser} />
      <div className="mx-auto max-w-5xl px-4 py-8 md:px-6 md:py-12">
        <div className="mb-8">
          <Link href="/pulse" className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/40 transition hover:text-white/70"><ArrowLeft className="h-3.5 w-3.5" /> Back to PULSE</Link>
          <h1 className="mt-4 text-2xl font-extrabold tracking-[-0.03em] text-white">Seller <span className="bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">Bid Console</span></h1>
          <p className="mt-1 text-sm text-white/40">Compete to fulfill demand clusters at the best price</p>
        </div>
        {isSeller ? <SellerBidDashboard /> : (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Lock className="h-12 w-12 text-violet-400/40" />
            <p className="mt-4 text-lg font-bold text-white">Seller Access Required</p>
            <p className="mt-1 text-sm text-white/40">Only approved sellers can bid on demand clusters.</p>
          </div>
        )}
      </div>
    </div>
  )
}

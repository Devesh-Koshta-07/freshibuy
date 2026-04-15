'use client'

import React, { useEffect } from 'react'

import Nav from '@/components/Nav'
import { getSocket } from '@/lib/socket'
import type { IUser } from '@/redux/userSlice'

export default function AdminFrame({
  user,
  children,
  onMenuChange,
}: {
  user: IUser
  children: React.ReactNode
  onMenuChange?: (menu: string) => void
}) {
  useEffect(() => {
    const userId = typeof user?._id === 'string' ? user._id : ''
    if (!userId) return

    const socket = getSocket()
    const emitIdentity = () => {
      socket.emit('identity', { userId, role: user?.role })
    }

    if (socket.connected) {
      emitIdentity()
    }

    socket.on('connect', emitIdentity)
    return () => {
      socket.off('connect', emitIdentity)
    }
  }, [user?._id, user?.role])

  return (
    <div className="relative min-h-[100svh] overflow-hidden bg-[linear-gradient(135deg,rgba(236,253,245,0.96)_0%,rgba(240,253,250,0.96)_45%,rgba(209,250,229,0.94)_100%)] text-[#052614] dark:bg-[linear-gradient(135deg,rgba(7,17,14,1)_0%,rgba(9,28,22,1)_55%,rgba(6,34,26,1)_100%)] dark:text-white">
      <Nav user={user} onMenuChange={onMenuChange} />
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-32 -top-28 h-[520px] w-[520px] rounded-full bg-emerald-500/15 blur-3xl dark:bg-emerald-400/10" />
        <div className="absolute -right-40 top-[-140px] h-[560px] w-[560px] rounded-full bg-lime-400/14 blur-3xl dark:bg-lime-300/8" />
        <div className="absolute inset-0 opacity-[0.08] [background-image:radial-gradient(circle_at_1px_1px,rgba(8,25,18,0.42)_1px,transparent_0)] [background-size:20px_20px] dark:opacity-[0.11] dark:[background-image:radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.18)_1px,transparent_0)]" />
      </div>

      <main className="relative mx-auto w-[92%] max-w-6xl pb-24 pt-24 sm:pt-28">{children}</main>
    </div>
  )
}

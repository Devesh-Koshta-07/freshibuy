import React from 'react'
import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { isModeratorOrAbove } from '@/lib/rbac'
import Nav from '@/components/Nav'
import type { IUser } from '@/redux/userSlice'

export default async function ModeratorLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()
  const userId = session?.user?.id
  const role = session?.user?.role

  if (!userId) redirect('/signin')
  if (!isModeratorOrAbove(role)) redirect('/unauthorized')

  const user: IUser = {
    _id: userId,
    name: session?.user?.name ?? 'Moderator',
    email: session?.user?.email ?? '',
    role: (role as IUser['role']) ?? 'moderator',
    image: session?.user?.image ?? undefined,
  }

  return (
    <>
      <Nav user={user} />
      <main className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(168,85,247,0.12),transparent_28%),linear-gradient(180deg,#f3f0f9_0%,#f7f5fb_48%,#f0edf5_100%)] pt-24 dark:bg-[radial-gradient(circle_at_top,rgba(168,85,247,0.16),transparent_20%),linear-gradient(180deg,#0e0a15_0%,#120e1a_52%,#0f0b16_100%)]">
        {children}
      </main>
    </>
  )
}

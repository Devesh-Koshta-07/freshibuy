import React from 'react'
import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { isSuperAdmin } from '@/lib/rbac'
import GodModeToggle from '@/components/superadmin/GodModeToggle'
import SuperAdminShell from '@/components/superadmin/SuperAdminShell'
import type { IUser } from '@/redux/userSlice'

export default async function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()
  const userId = session?.user?.id
  const role = session?.user?.role

  if (!userId) redirect('/signin')
  if (!isSuperAdmin(role)) redirect('/unauthorized')

  const user: IUser = {
    _id: userId,
    name: session?.user?.name ?? 'Super Admin',
    email: session?.user?.email ?? '',
    role: (role as IUser['role']) ?? 'superadmin',
    image: session?.user?.image ?? undefined,
  }

  return (
    <SuperAdminShell user={user}>
      <GodModeToggle />
      {children}
    </SuperAdminShell>
  )
}

import React from 'react'
import { redirect } from 'next/navigation'

import { auth } from '@/auth'
import AdminFrame from '@/components/admin/AdminFrame'
import type { IUser } from '@/redux/userSlice'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()
  const userId = session?.user?.id
  const role = session?.user?.role

  if (!userId) redirect('/signin')
  if (role !== 'admin') redirect('/unauthorized')

  const user: IUser = {
    _id: userId,
    name: session?.user?.name ?? 'Freshiby Admin',
    email: session?.user?.email ?? '',
    role: 'admin',
    image: session?.user?.image ?? undefined,
  }

  return <AdminFrame user={user}>{children}</AdminFrame>
}


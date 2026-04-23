import { redirect } from 'next/navigation'

import { auth } from '@/auth'
import { isAdminOrAbove } from '@/lib/rbac'

import AdminDashboardClient from './AdminDashboardClient'

export default async function AdminPage() {
  const session = await auth()
  const userId = session?.user?.id
  const role = session?.user?.role

  if (!userId) redirect('/signin')
  if (!isAdminOrAbove(role)) redirect('/unauthorized')

  return <AdminDashboardClient />
}

import { redirect } from 'next/navigation'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { isAdminOrAbove } from '@/lib/rbac'
import { getManageOrdersView, type PlainOrder } from '@/lib/admin/manageOrders'

import ManageOrdersClient from './ManageOrdersClient'

export default async function ManageOrdersPage() {
  const session = await auth()
  const userId = session?.user?.id
  const role = session?.user?.role

  if (!userId) {
    redirect('/signin')
  }
  if (!isAdminOrAbove(role)) {
    redirect('/unauthorized')
  }

  let plainOrders: PlainOrder[] = []
  let errorMessage: string | null = null

  try {
    await connectDB()
    plainOrders = await getManageOrdersView(userId)
  } catch {
    plainOrders = []
    errorMessage =
      "We couldn't load orders right now. Please refresh. If you're running locally, verify `MONGODB_URL` in `.env.local`."
  }

  return <ManageOrdersClient viewerId={userId} viewerRole="admin" orders={plainOrders} errorMessage={errorMessage} />
}

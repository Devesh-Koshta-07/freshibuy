import { redirect } from 'next/navigation'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import User from '@/models/user.model'
import type { IUser } from '@/redux/userSlice'

import SellerDashboardClient from './SellerDashboardClient'

export default async function SellerDashboardPage() {
  const session = await auth()
  const userId = session?.user?.id
  const role = session?.user?.role

  if (!userId) redirect('/signin')
  if (role !== 'user') redirect('/unauthorized')

  let plainUser: IUser = {
    _id: userId,
    name: session?.user?.name ?? 'Freshiby Seller',
    email: session?.user?.email ?? '',
    role: 'user',
    image: session?.user?.image ?? undefined,
  }

  try {
    await connectDB()
    const user = (await User.findById(userId).select('-password').lean()) as Record<string, unknown> | null
    if (user) {
      plainUser = JSON.parse(JSON.stringify(user)) as IUser
    }
  } catch {
    // ignore, fall back to session user
  }

  return <SellerDashboardClient user={plainUser} />
}


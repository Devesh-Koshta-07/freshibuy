import { redirect } from 'next/navigation'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import User from '@/models/user.model'
import type { IUser } from '@/redux/userSlice'

import MyAccountClient from './MyAccountClient'

export const metadata = {
  title: 'My Account | FRESHIBY',
  description: 'Manage your Freshiby profile, seller requests, and account tools.',
}

export default async function MyAccountPage() {
  const session = await auth()
  const userId = session?.user?.id
  const role = session?.user?.role

  if (!userId) redirect('/signin')
  if (role !== 'user') redirect('/unauthorized')

  let plainUser: IUser = {
    _id: userId,
    name: session?.user?.name ?? 'Freshiby User',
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
    // ignore and fall back to session data
  }

  return <MyAccountClient user={plainUser} />
}

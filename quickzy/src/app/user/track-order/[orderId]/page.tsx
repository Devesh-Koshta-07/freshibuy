import { redirect } from 'next/navigation'

import { auth } from '@/auth'
import Nav from '@/components/Nav'
import connectDB from '@/lib/db'
import User from '@/models/user.model'
import type { IUser } from '@/redux/userSlice'

import TrackOrderClient from './TrackOrderClient'

import { normalizeRole } from '@/lib/rbac'

export default async function TrackOrderPage() {
  const session = await auth()
  const sessionUser = session?.user

  if (!sessionUser?.id) {
    redirect('/signin')
  }

  const fallbackUser: IUser = {
    _id: sessionUser.id,
    name: sessionUser.name ?? 'Freshiby Customer',
    email: sessionUser.email ?? '',
    role: normalizeRole(sessionUser.role),
    image: sessionUser.image ?? undefined,
  }

  let plainUser = fallbackUser

  try {
    await connectDB()

    const user = (await User.findById(sessionUser.id).select('-password').lean()) as IUser | null
    if (user) {
      plainUser = {
        ...JSON.parse(JSON.stringify(user)),
        role: normalizeRole(user.role),
      }
    }
  } catch {
    plainUser = fallbackUser
  }

  return (
    <>
      <Nav user={plainUser} />
      <TrackOrderClient
        viewerId={String(plainUser._id ?? sessionUser.id)}
        viewerName={plainUser.name ?? 'Freshiby Customer'}
        viewerImage={plainUser.image ?? undefined}
        viewerRole={plainUser.role}
      />
    </>
  )
}

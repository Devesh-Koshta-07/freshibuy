import { redirect } from 'next/navigation'

import { auth } from '@/auth'
import GeoUpdater from '@/components/GeoUpdater'
import Nav from '@/components/Nav'
import connectDB from '@/lib/db'
import User from '@/models/user.model'
import type { IUser } from '@/redux/userSlice'

import CurrentOrderClient from './CurrentOrderClient'

const normalizeRole = (role: unknown): IUser['role'] =>
  role === 'admin' || role === 'user' || role === 'deliveryboy' || role === 'deliveryBoy'
    ? role === 'deliveryBoy'
      ? 'deliveryboy'
      : role
    : 'user'

export default async function DeliveryCurrentOrderPage() {
  const session = await auth()
  const sessionUser = session?.user

  if (!sessionUser?.id) {
    redirect('/signin')
  }

  const fallbackUser: IUser = {
    _id: sessionUser.id,
    name: sessionUser.name ?? 'Freshiby Delivery Partner',
    email: sessionUser.email ?? '',
    role: normalizeRole(sessionUser.role),
    image: sessionUser.image ?? undefined,
  }

  if (fallbackUser.role !== 'deliveryboy') {
    redirect('/unauthorized')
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

  if (plainUser.role !== 'deliveryboy') {
    redirect('/unauthorized')
  }

  return (
    <>
      <GeoUpdater userId={String(plainUser._id ?? sessionUser.id)} role={plainUser.role} />
      <Nav user={plainUser} />
      <CurrentOrderClient
        viewer={{
          id: String(plainUser._id ?? sessionUser.id),
          name: plainUser.name ?? 'Freshiby Delivery Partner',
          image: plainUser.image ?? undefined,
        }}
      />
    </>
  )
}

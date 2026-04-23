import { redirect } from 'next/navigation'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { isAdminOrAbove } from '@/lib/rbac'
import User from '@/models/user.model'

import StoreProfileClient from './StoreProfileClient'

type PlainStoreProfile = {
  name: string
  logo?: string
  banner?: string
  address?: string
  about?: string
  phone?: string
  email?: string
  businessHours?: string
  website?: string
  latitude?: number
  longitude?: number
  radiusKm?: number
}

export default async function StoreProfilePage() {
  const session = await auth()
  const userId = session?.user?.id
  const role = session?.user?.role

  if (!userId) redirect('/signin')
  if (!isAdminOrAbove(role)) redirect('/unauthorized')

  let storeProfile: PlainStoreProfile = {
    name: session?.user?.name ?? 'Store',
  }

  let errorMessage: string | null = null

  try {
    await connectDB()
    const user = (await User.findById(userId).select('-password').lean()) as Record<string, unknown> | null
    if (!user) redirect('/signin')

    const profile = (user.storeProfile ?? {}) as Record<string, unknown>
    storeProfile = {
      name:
        typeof profile.name === 'string' && profile.name.trim()
          ? profile.name
          : (typeof user.name === 'string' && user.name.trim() ? user.name : 'Store'),
      logo:
        typeof profile.logo === 'string' && profile.logo.trim()
          ? profile.logo
          : (typeof user.image === 'string' ? (user.image as string) : undefined),
      banner: typeof profile.banner === 'string' ? profile.banner : undefined,
      address: typeof profile.address === 'string' ? profile.address : undefined,
      about: typeof profile.about === 'string' ? profile.about : undefined,
      phone: typeof profile.phone === 'string' ? profile.phone : undefined,
      email: typeof profile.email === 'string' ? profile.email : undefined,
      businessHours: typeof profile.businessHours === 'string' ? profile.businessHours : undefined,
      website: typeof profile.website === 'string' ? profile.website : undefined,
      latitude: typeof profile.latitude === 'number' ? profile.latitude : undefined,
      longitude: typeof profile.longitude === 'number' ? profile.longitude : undefined,
      radiusKm: typeof profile.radiusKm === 'number' ? profile.radiusKm : 10,
    }
  } catch {
    errorMessage =
      "We couldn't load your store profile right now. Please refresh. If you're running locally, verify `MONGODB_URL` in `.env.local`."
  }

  return <StoreProfileClient initialProfile={storeProfile} errorMessage={errorMessage} />
}

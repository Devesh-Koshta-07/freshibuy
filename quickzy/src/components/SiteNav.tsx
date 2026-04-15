import { auth } from '@/auth'
import connectDB from '@/lib/db'
import User from '@/models/user.model'
import type { IUser } from '@/redux/userSlice'

import Nav from './Nav'

const normalizeRole = (role: unknown): IUser['role'] =>
  role === 'admin' || role === 'user' || role === 'deliveryboy' || role === 'deliveryBoy'
    ? role === 'deliveryBoy'
      ? 'deliveryboy'
      : role
    : 'user'

const fallbackUserFromSession = (sessionUser: {
  id: string
  name?: string | null
  email?: string | null
  role?: string | null
  image?: string | null
}): IUser => ({
  _id: sessionUser.id,
  name: sessionUser.name ?? 'Freshiby User',
  email: sessionUser.email ?? '',
  role: normalizeRole(sessionUser.role),
  image: sessionUser.image ?? undefined,
})

export default async function SiteNav() {
  const session = await auth()
  const sessionUser = session?.user

  if (!sessionUser?.id) {
    return <Nav user={null} />
  }

  const fallbackUser = fallbackUserFromSession(sessionUser)

  try {
    await connectDB()

    const user = (await User.findById(sessionUser.id)
      .select('name email role image')
      .lean()) as { _id?: unknown; name?: unknown; email?: unknown; role?: unknown; image?: unknown } | null

    if (!user?._id) {
      return <Nav user={fallbackUser} />
    }

    return (
      <Nav
        user={{
          _id: String(user._id),
          name: typeof user.name === 'string' && user.name.trim() ? user.name : fallbackUser.name,
          email: typeof user.email === 'string' ? user.email : fallbackUser.email,
          role: normalizeRole(user.role),
          image: typeof user.image === 'string' ? user.image : fallbackUser.image,
        }}
      />
    )
  } catch {
    return <Nav user={fallbackUser} />
  }
}

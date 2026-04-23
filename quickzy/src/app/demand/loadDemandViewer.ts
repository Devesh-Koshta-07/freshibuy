import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { normalizeRole } from '@/lib/rbac'
import User from '@/models/user.model'

export async function loadDemandViewer() {
  const session = await auth()
  const sessionUser = session?.user

  if (!sessionUser?.id) {
    return null
  }

  let plainUser = {
    _id: sessionUser.id,
    name: sessionUser.name ?? 'Freshiby User',
    email: sessionUser.email ?? '',
    role: normalizeRole(sessionUser.role),
    image: sessionUser.image ?? undefined,
  }

  try {
    await connectDB()
    const user = (await User.findById(sessionUser.id).select('name email role image').lean()) as
      | {
          _id?: unknown
          name?: unknown
          email?: unknown
          role?: unknown
          image?: unknown
        }
      | null

    if (user?._id) {
      plainUser = {
        _id: String(user._id),
        name: typeof user.name === 'string' ? user.name : plainUser.name,
        email: typeof user.email === 'string' ? user.email : plainUser.email,
        role: normalizeRole(user.role),
        image: typeof user.image === 'string' ? user.image : plainUser.image,
      }
    }
  } catch {
    return plainUser
  }

  return plainUser
}

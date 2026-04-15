import { redirect } from 'next/navigation'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { getUserOrdersView, type PlainUserOrder } from '@/lib/userOrders'
import User from '@/models/user.model'
import type { IUser } from '@/redux/userSlice'

import MyOrdersClient from './MyOrdersClient'

export default async function MyOrdersPage() {
  const session = await auth()
  const userId = session?.user?.id

  if (!userId) {
    redirect('/signin')
  }

  let plainUser: IUser = {
    _id: userId,
    name: session?.user?.name ?? 'Freshiby Customer',
    email: session?.user?.email ?? '',
    role: 'user',
    image: session?.user?.image ?? undefined,
  }
  let plainOrders: PlainUserOrder[] = []
  let errorMessage: string | null = null

  try {
    await connectDB()

    const user = (await User.findById(userId).select('-password').lean()) as Record<string, unknown> | null
    if (!user) {
      redirect('/signin')
    }

    plainUser = JSON.parse(JSON.stringify(user)) as IUser
    plainOrders = await getUserOrdersView(userId)
  } catch {
    plainOrders = []
    errorMessage =
      "We couldn't load your orders right now. Please refresh. If you're running locally, verify `MONGODB_URL` in `.env.local`."
  }

  return <MyOrdersClient user={plainUser} orders={plainOrders} errorMessage={errorMessage} />
}

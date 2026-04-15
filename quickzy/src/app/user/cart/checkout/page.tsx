import { redirect } from 'next/navigation'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import User from '@/models/user.model'

import CheckoutClient from './CheckoutClient'

export default async function CheckoutPage() {
  await connectDB()
  const session = await auth()

  const userId = session?.user?.id
  if (!userId) {
    redirect('/signin')
  }

  const user = await User.findById(userId).select('-password')
  if (!user) {
    redirect('/signin')
  }

  const plainUser = JSON.parse(JSON.stringify(user))
  return <CheckoutClient user={plainUser} />
}

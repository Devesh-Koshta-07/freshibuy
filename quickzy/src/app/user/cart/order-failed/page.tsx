import { redirect } from 'next/navigation'
import { Metadata } from 'next'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import User from '@/models/user.model'

import OrderFailedClient from './OrderFailedClient'

export const metadata: Metadata = {
  title: 'Order Failed | FRESHIBY',
  description: 'Payment was cancelled or failed.',
}

interface Props {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function OrderFailedPage({ searchParams }: Props) {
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

  const params = await searchParams
  const groupId = typeof params.groupId === 'string' ? params.groupId : null
  const plainUser = JSON.parse(JSON.stringify(user))

  return <OrderFailedClient user={plainUser} groupId={groupId} />
}

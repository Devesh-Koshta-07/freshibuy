import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { normalizeRole, SELF_ASSIGNABLE_ROLES } from '@/lib/rbac'
import User from '@/models/user.model'

export async function POST(request: NextRequest) {
  try {
    await connectDB()

    const session = await auth()
    if (!session?.user?.email) {
      return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    }

    const { role, mobile } = (await request.json()) as { role?: unknown; mobile?: unknown }
    const normalizedRole = normalizeRole(role)

    if (!SELF_ASSIGNABLE_ROLES.includes(normalizedRole)) {
      return NextResponse.json(
        { message: 'Invalid role. Super Admin is system-assigned only.' },
        { status: 400 },
      )
    }

    const normalizedMobile =
      typeof mobile === 'string' ? mobile.replace(/\D/g, '').slice(0, 10) : ''

    const user = await User.findOneAndUpdate(
      { email: session.user.email },
      {
        $set: {
          role: normalizedRole,
          mobile: normalizedMobile || undefined,
        },
      },
      { new: true },
    )

    if (!user) {
      return NextResponse.json({ message: 'User not found.' }, { status: 404 })
    }

    return NextResponse.json(
      {
        _id: String(user._id),
        role: normalizedRole,
        mobile: user.mobile ?? '',
      },
      { status: 200 },
    )
  } catch (error) {
    return NextResponse.json(
      { message: `edit role and mobile error: ${error}` },
      { status: 500 },
    )
  }
}

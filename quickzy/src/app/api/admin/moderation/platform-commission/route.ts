import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import { isPlatformAdmin } from '@/lib/marketplace/permissions'
import { getPlatformCommissionPercent, setPlatformCommissionPercent } from '@/lib/marketplace/settings'
import { isAdminOrAbove } from '@/lib/rbac'
import { ValidationError } from '@/lib/marketplace/validators'

export async function GET() {
  try {
    const session = await auth()
    const adminId = session?.user?.id
    const role = session?.user?.role
    if (!adminId) return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    if (!isAdminOrAbove(role)) return NextResponse.json({ message: 'Unauthorized access' }, { status: 403 })
    if (!isPlatformAdmin(session)) return NextResponse.json({ message: 'Forbidden' }, { status: 403 })

    const percent = await getPlatformCommissionPercent()
    return NextResponse.json({ percent }, { status: 200 })
  } catch (error) {
    return NextResponse.json({ message: `get platform commission error ${error}` }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await auth()
    const adminId = session?.user?.id
    const role = session?.user?.role
    if (!adminId) return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    if (!isAdminOrAbove(role)) return NextResponse.json({ message: 'Unauthorized access' }, { status: 403 })
    if (!isPlatformAdmin(session)) return NextResponse.json({ message: 'Forbidden' }, { status: 403 })

    const payload = (await request.json().catch(() => null)) as { percent?: unknown } | null
    const numeric = typeof payload?.percent === 'number' ? payload.percent : Number(payload?.percent)
    if (!Number.isFinite(numeric)) {
      throw new ValidationError('Invalid platform commission percent')
    }
    if (numeric < 0 || numeric > 30) {
      throw new ValidationError('Platform commission must be between 0 and 30')
    }

    const updated = await setPlatformCommissionPercent(numeric)
    return NextResponse.json({ percent: updated }, { status: 200 })
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ message: error.message }, { status: error.status })
    }
    return NextResponse.json({ message: `set platform commission error ${error}` }, { status: 500 })
  }
}


import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { isPlatformAdmin } from '@/lib/marketplace/permissions'
import { createNotification } from '@/lib/marketplace/notifications'
import { isAdminOrAbove } from '@/lib/rbac'
import { safeTrim, ValidationError } from '@/lib/marketplace/validators'
import User from '@/models/user.model'

export async function PATCH(request: NextRequest, context: { params: Promise<{ sellerId: string }> }) {
  try {
    const session = await auth()
    const adminId = session?.user?.id
    const role = session?.user?.role
    if (!adminId) return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    if (!isAdminOrAbove(role)) return NextResponse.json({ message: 'Unauthorized access' }, { status: 403 })
    if (!isPlatformAdmin(session)) return NextResponse.json({ message: 'Forbidden' }, { status: 403 })

    const { sellerId } = await context.params
    if (!sellerId || !mongoose.Types.ObjectId.isValid(sellerId)) {
      return NextResponse.json({ message: 'Invalid seller id' }, { status: 400 })
    }

    const payload = (await request.json().catch(() => null)) as { action?: unknown; reason?: unknown } | null
    const action = typeof payload?.action === 'string' ? payload.action : ''
    const reason = safeTrim(payload?.reason).slice(0, 600)

    if (!['suspend', 'unsuspend', 'verify', 'unverify'].includes(action)) {
      return NextResponse.json({ message: 'Invalid action' }, { status: 400 })
    }

    await connectDB()

    const seller = await User.findById(sellerId).select('role sellerStatus').lean()
    if (!seller) return NextResponse.json({ message: 'Seller not found' }, { status: 404 })
    if ((seller as { role?: unknown }).role !== 'user') {
      return NextResponse.json({ message: 'Only users can be sellers' }, { status: 400 })
    }

    const update: Record<string, unknown> = {}

    if (action === 'suspend') {
      update['sellerStatus.isSuspended'] = true
      update['sellerStatus.suspendedAt'] = new Date()
      update['sellerStatus.suspendedReason'] = reason || 'Suspended by moderation'
    }

    if (action === 'unsuspend') {
      update['sellerStatus.isSuspended'] = false
      update['sellerStatus.suspendedAt'] = null
      update['sellerStatus.suspendedReason'] = null
    }

    if (action === 'verify') {
      update['sellerStatus.isVerified'] = true
      update['sellerStatus.verifiedAt'] = new Date()
    }

    if (action === 'unverify') {
      update['sellerStatus.isVerified'] = false
      update['sellerStatus.verifiedAt'] = null
    }

    await User.updateOne({ _id: new mongoose.Types.ObjectId(sellerId) }, { $set: update })

    await createNotification({
      userId: new mongoose.Types.ObjectId(sellerId),
      type: `seller_${action}`,
      title:
        action === 'suspend'
          ? 'Seller account suspended'
          : action === 'unsuspend'
            ? 'Seller account restored'
            : action === 'verify'
              ? 'Verified seller badge granted'
              : 'Verified seller badge removed',
      message: reason || 'Your seller account status changed.',
      href: '/demand',
      data: { sellerId },
    })

    return NextResponse.json({ ok: true }, { status: 200 })
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ message: error.message }, { status: error.status })
    }
    return NextResponse.json({ message: `moderate seller error ${error}` }, { status: 500 })
  }
}

import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { emitAdminSidebarRefresh } from '@/lib/emitEventHandler'
import { isPlatformAdmin } from '@/lib/marketplace/permissions'
import { createNotification } from '@/lib/marketplace/notifications'
import { safeTrim, ValidationError } from '@/lib/marketplace/validators'
import Grocery from '@/models/grocery.model'
import SellerRequest from '@/models/sellerRequest.model'

export async function PATCH(request: NextRequest, context: { params: Promise<{ requestId: string }> }) {
  try {
    const session = await auth()
    const adminId = session?.user?.id
    const role = session?.user?.role
    if (!adminId) return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    if (role !== 'admin') return NextResponse.json({ message: 'Unauthorized access' }, { status: 403 })
    if (!isPlatformAdmin(session)) return NextResponse.json({ message: 'Forbidden' }, { status: 403 })

    const { requestId } = await context.params
    if (!requestId || !mongoose.Types.ObjectId.isValid(requestId)) {
      return NextResponse.json({ message: 'Invalid request id' }, { status: 400 })
    }

    const payload = (await request.json().catch(() => null)) as { action?: unknown; reason?: unknown } | null
    const action = typeof payload?.action === 'string' ? payload.action : ''
    const reason = safeTrim(payload?.reason).slice(0, 600)

    if (!['flag', 'block', 'unflag'].includes(action)) {
      return NextResponse.json({ message: 'Invalid action' }, { status: 400 })
    }

    await connectDB()

    const doc = await SellerRequest.findById(requestId)
    if (!doc) return NextResponse.json({ message: 'Request not found' }, { status: 404 })

    const moderatedBy = new mongoose.Types.ObjectId(adminId)

    if (action === 'unflag') {
      doc.moderation = { status: 'ok', moderatedBy, moderatedAt: new Date() }
      await doc.save()

      await createNotification({
        userId: doc.store,
        type: 'seller_request_unflagged',
        title: 'Seller request cleared',
        message: `${doc.productName}`,
        href: '/admin/seller-requests',
        data: { requestId },
      })

      await emitAdminSidebarRefresh('seller-request-unflagged', { requestId })

      return NextResponse.json({ ok: true }, { status: 200 })
    }

    if (action === 'flag') {
      doc.moderation = { status: 'flagged', reason: reason || 'Flagged by moderation', moderatedBy, moderatedAt: new Date() }
      await doc.save()

      await createNotification({
        userId: doc.store,
        type: 'seller_request_flagged',
        title: 'Seller request flagged',
        message: `${doc.productName}${reason ? ` · ${reason}` : ''}`,
        href: '/admin/seller-requests',
        data: { requestId },
      })

      await createNotification({
        userId: doc.seller,
        type: 'seller_request_flagged',
        title: 'Request flagged',
        message: `${doc.productName}${reason ? ` · ${reason}` : ''}`,
        href: '/user/seller',
        data: { requestId },
      })

      await emitAdminSidebarRefresh('seller-request-flagged', { requestId })

      return NextResponse.json({ ok: true }, { status: 200 })
    }

    // action === 'block'
    doc.moderation = { status: 'blocked', reason: reason || 'Blocked by moderation', moderatedBy, moderatedAt: new Date() }
    await doc.save()

    if (doc.decision?.approvedGrocery && mongoose.Types.ObjectId.isValid(String(doc.decision.approvedGrocery))) {
      await Grocery.updateOne({ _id: doc.decision.approvedGrocery }, { $set: { isActive: false } })
    } else {
      await Grocery.updateMany({ sellerRequest: doc._id }, { $set: { isActive: false } })
    }

    await createNotification({
      userId: doc.store,
      type: 'seller_request_blocked',
      title: 'Seller request blocked',
      message: `${doc.productName}${reason ? ` · ${reason}` : ''}`,
      href: '/admin/seller-requests',
      data: { requestId },
    })

    await createNotification({
      userId: doc.seller,
      type: 'seller_request_blocked',
      title: 'Request blocked',
      message: `${doc.productName}${reason ? ` · ${reason}` : ''}`,
      href: '/user/seller',
      data: { requestId },
    })

    await emitAdminSidebarRefresh('seller-request-blocked', { requestId })

    return NextResponse.json({ ok: true }, { status: 200 })
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ message: error.message }, { status: error.status })
    }
    return NextResponse.json({ message: `moderate seller request error ${error}` }, { status: 500 })
  }
}

import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { createNotification } from '@/lib/marketplace/notifications'
import { sellerAcceptCounterOffer } from '@/lib/marketplace/sellerRequests'
import { ValidationError, parsePercent, toObjectId } from '@/lib/marketplace/validators'
import SellerRequest from '@/models/sellerRequest.model'

export async function PATCH(request: NextRequest, context: { params: Promise<{ requestId: string }> }) {
  try {
    const session = await auth()
    const userId = session?.user?.id
    const role = session?.user?.role

    if (!userId) return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    if (role !== 'user') return NextResponse.json({ message: 'Forbidden' }, { status: 403 })

    const { requestId } = await context.params
    if (!requestId || !mongoose.Types.ObjectId.isValid(requestId)) {
      return NextResponse.json({ message: 'Invalid request id' }, { status: 400 })
    }

    const payload = (await request.json().catch(() => null)) as { action?: unknown; commission_offer_percentage?: unknown } | null
    const action = typeof payload?.action === 'string' ? payload.action : ''

    if (action === 'accept_counter') {
      const result = await sellerAcceptCounterOffer({
        requestId: new mongoose.Types.ObjectId(requestId),
        sellerId: new mongoose.Types.ObjectId(userId),
      })
      if (!result.ok) return NextResponse.json({ message: result.message }, { status: result.status })

      await createNotification({
        userId: result.request.store,
        type: 'seller_request_counter_accepted',
        title: 'Counter offer accepted',
        message: `${result.request.productName} · ${result.request.commissionOfferPercent}% commission`,
        href: '/admin/seller-requests',
        data: { requestId },
      })

      return NextResponse.json({ ok: true }, { status: 200 })
    }

    if (action === 'update_offer') {
      const nextPercent = parsePercent(payload?.commission_offer_percentage, 'Commission offer percentage')
      await connectDB()
      const doc = await SellerRequest.findOne({ _id: new mongoose.Types.ObjectId(requestId), seller: new mongoose.Types.ObjectId(userId) })
      if (!doc) return NextResponse.json({ message: 'Request not found' }, { status: 404 })
      if (doc.status !== 'pending') return NextResponse.json({ message: 'Request already decided' }, { status: 400 })

      doc.commissionOfferPercent = nextPercent
      await doc.save()

      await createNotification({
        userId: doc.store,
        type: 'seller_request_offer_updated',
        title: 'Seller updated offer',
        message: `${doc.productName} · now ${nextPercent}% commission`,
        href: '/admin/seller-requests',
        data: { requestId },
      })

      return NextResponse.json({ ok: true }, { status: 200 })
    }

    if (action === 'cancel') {
      await connectDB()
      const doc = await SellerRequest.findOne({ _id: new mongoose.Types.ObjectId(requestId), seller: new mongoose.Types.ObjectId(userId) })
      if (!doc) return NextResponse.json({ message: 'Request not found' }, { status: 404 })
      if (doc.status !== 'pending') return NextResponse.json({ message: 'Request already decided' }, { status: 400 })

      doc.status = 'rejected'
      doc.decision = {
        decidedBy: toObjectId(userId, 'seller'),
        decidedAt: new Date(),
        rejectedReason: 'Cancelled by seller',
      }
      await doc.save()

      await createNotification({
        userId: doc.store,
        type: 'seller_request_cancelled',
        title: 'Seller request cancelled',
        message: `${doc.productName}`,
        href: '/admin/seller-requests',
        data: { requestId },
      })

      return NextResponse.json({ ok: true }, { status: 200 })
    }

    return NextResponse.json({ message: 'Invalid action' }, { status: 400 })
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ message: error.message }, { status: error.status })
    }
    return NextResponse.json({ message: `update seller request error ${error}` }, { status: 500 })
  }
}


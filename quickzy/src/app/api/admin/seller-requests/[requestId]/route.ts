import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { emitAdminSidebarRefresh } from '@/lib/emitEventHandler'
import { sendMarketplaceEmail } from '@/lib/marketplace/email'
import { createNotification } from '@/lib/marketplace/notifications'
import { approveSellerRequest, counterOfferCommission, rejectSellerRequest } from '@/lib/marketplace/sellerRequests'
import { ValidationError, parsePercent, safeTrim } from '@/lib/marketplace/validators'
import User from '@/models/user.model'

export async function PATCH(request: NextRequest, context: { params: Promise<{ requestId: string }> }) {
  try {
    const session = await auth()
    const storeId = session?.user?.id
    const role = session?.user?.role

    if (!storeId) return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    if (role !== 'admin') return NextResponse.json({ message: 'Unauthorized access' }, { status: 403 })

    const { requestId } = await context.params
    if (!requestId || !mongoose.Types.ObjectId.isValid(requestId)) {
      return NextResponse.json({ message: 'Invalid request id' }, { status: 400 })
    }

    const payload = (await request.json().catch(() => null)) as
      | { action?: unknown; reason?: unknown; counter_offer_percentage?: unknown; message?: unknown }
      | null

    const action = typeof payload?.action === 'string' ? payload.action : ''
    const storeObjectId = new mongoose.Types.ObjectId(storeId)
    const requestObjectId = new mongoose.Types.ObjectId(requestId)

    if (action === 'approve') {
      const result = await approveSellerRequest({ requestId: requestObjectId, storeId: storeObjectId, decidedBy: storeObjectId })
      if (!result.ok) return NextResponse.json({ message: result.message }, { status: result.status })

      await createNotification({
        userId: result.request.seller,
        type: 'seller_request_approved',
        title: 'Request approved',
        message: `${result.request.productName} is now live in the store.`,
        href: '/user/seller',
        data: { requestId, groceryId: String(result.groceryId) },
      })

      const sellerUser = (await User.findById(result.request.seller).select('email').lean()) as { email?: unknown } | null
      const sellerEmail = typeof sellerUser?.email === 'string' ? sellerUser.email : ''
      if (sellerEmail) {
        await sendMarketplaceEmail({
          to: sellerEmail,
          subject: 'FRESHIBY · Your product was approved',
          html: `<p>Your request for <b>${result.request.productName}</b> was approved.</p><p>Open: /user/seller</p>`,
        })
      }

      await emitAdminSidebarRefresh('seller-request-approved', {
        requestId,
        groceryId: String(result.groceryId),
      })

      return NextResponse.json({ ok: true, groceryId: String(result.groceryId) }, { status: 200 })
    }

    if (action === 'reject') {
      const reason = safeTrim(payload?.reason).slice(0, 500)
      const result = await rejectSellerRequest({
        requestId: requestObjectId,
        storeId: storeObjectId,
        decidedBy: storeObjectId,
        reason,
      })
      if (!result.ok) return NextResponse.json({ message: result.message }, { status: result.status })

      await createNotification({
        userId: result.request.seller,
        type: 'seller_request_rejected',
        title: 'Request rejected',
        message: reason ? `${result.request.productName} · ${reason}` : `${result.request.productName}`,
        href: '/user/seller',
        data: { requestId },
      })

      const sellerUser = (await User.findById(result.request.seller).select('email').lean()) as { email?: unknown } | null
      const sellerEmail = typeof sellerUser?.email === 'string' ? sellerUser.email : ''
      if (sellerEmail) {
        await sendMarketplaceEmail({
          to: sellerEmail,
          subject: 'FRESHIBY · Your product request was rejected',
          html: `<p>Your request for <b>${result.request.productName}</b> was rejected.</p>${reason ? `<p>Reason: ${reason}</p>` : ''}<p>Open: /user/seller</p>`,
        })
      }

      await emitAdminSidebarRefresh('seller-request-rejected', { requestId })

      return NextResponse.json({ ok: true }, { status: 200 })
    }

    if (action === 'counter_offer') {
      const percent = parsePercent(payload?.counter_offer_percentage, 'Counter offer percentage')
      const message = safeTrim(payload?.message).slice(0, 300)
      const result = await counterOfferCommission({
        requestId: requestObjectId,
        storeId: storeObjectId,
        decidedBy: storeObjectId,
        percent,
        message,
      })
      if (!result.ok) return NextResponse.json({ message: result.message }, { status: result.status })

      await createNotification({
        userId: result.request.seller,
        type: 'seller_request_countered',
        title: 'Commission counter offer',
        message: `${result.request.productName} · countered at ${percent}%`,
        href: '/user/seller',
        data: { requestId, counterOfferPercent: percent },
      })

      await emitAdminSidebarRefresh('seller-request-countered', { requestId, counterOfferPercent: percent })

      return NextResponse.json({ ok: true }, { status: 200 })
    }

    return NextResponse.json({ message: 'Invalid action' }, { status: 400 })
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ message: error.message }, { status: error.status })
    }
    await connectDB().catch(() => null)
    return NextResponse.json({ message: `update admin seller request error ${error}` }, { status: 500 })
  }
}

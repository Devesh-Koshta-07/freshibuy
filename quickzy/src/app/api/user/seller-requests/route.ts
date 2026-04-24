import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import uploadOnCloudinary from '@/lib/cloudinary'
import connectDB from '@/lib/db'
import { emitAdminSidebarRefresh } from '@/lib/emitEventHandler'
import { createNotification } from '@/lib/marketplace/notifications'
import { ensureSellerCanSubmit, ensureStoreOwner, enforceSellerRequestRateLimit, submitSellerRequest } from '@/lib/marketplace/sellerRequests'
import {
  ValidationError,
  buildSellerRequestDedupeKey,
  parsePercent,
  parsePositiveInt,
  parsePositivePrice,
  toObjectId,
  validateCategory,
  validateDescription,
  validateImageFiles,
  validateName,
  validatePickupAddress,
  validateUnit,
} from '@/lib/marketplace/validators'
import { sendMarketplaceEmail } from '@/lib/marketplace/email'
import SellerRequest from '@/models/sellerRequest.model'
import User from '@/models/user.model'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50

const asNumber = (value: string | null) => {
  if (!value) return null
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : null
}

export async function GET(request: NextRequest) {
  try {
    const session = await auth()
    const userId = session?.user?.id
    if (!userId) return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })

    await connectDB()

    const { searchParams } = request.nextUrl
    const limit = Math.min(MAX_LIMIT, Math.max(1, asNumber(searchParams.get('limit')) ?? DEFAULT_LIMIT))
    const cursor = searchParams.get('cursor')
    const status = searchParams.get('status')

    if (cursor && !mongoose.Types.ObjectId.isValid(cursor)) {
      return NextResponse.json({ message: 'Invalid cursor' }, { status: 400 })
    }

    const query: Record<string, unknown> = { seller: new mongoose.Types.ObjectId(userId) }
    if (status && ['pending', 'approved', 'rejected'].includes(status)) {
      query.status = status
    }
    if (cursor) {
      query._id = { $lt: new mongoose.Types.ObjectId(cursor) }
    }

    const docs = (await SellerRequest.find(query)
      .sort({ _id: -1 })
      .limit(limit)
      .select(
        'store productName productCategory productPrice productUnit availableQuantity imageUrls pickupLocation commissionOfferPercent negotiation status moderation decision createdAt',
      )
      .lean()) as Array<Record<string, unknown>>

    const storeIds = Array.from(new Set(docs.map((doc) => (doc.store ? String(doc.store) : '')).filter(Boolean)))

    const storeDocs = storeIds.length
      ? ((await User.find({ _id: { $in: storeIds } }).select('name image storeProfile').lean()) as unknown as Array<Record<string, unknown>>)
      : []

    const storeById = new Map<string, { name: string; logo?: string }>()
    for (const store of storeDocs) {
      const id = store._id ? String(store._id) : ''
      if (!id) continue
      const profile = (store.storeProfile ?? {}) as Record<string, unknown>
      const fallbackName = typeof store.name === 'string' && store.name.trim() ? store.name : 'Store'
      const fallbackLogo = typeof store.image === 'string' ? store.image : undefined
      storeById.set(id, {
        name: typeof profile.name === 'string' && profile.name.trim() ? profile.name : fallbackName,
        logo: typeof profile.logo === 'string' && profile.logo.trim() ? profile.logo : fallbackLogo,
      })
    }

    const items = docs.map((doc) => {
      const storeId = doc.store ? String(doc.store) : ''
      const storeInfo = storeById.get(storeId)
      return {
        _id: doc._id ? String(doc._id) : '',
        storeId,
        storeName: storeInfo?.name,
        storeLogo: storeInfo?.logo,
        productName: doc.productName,
        productCategory: doc.productCategory,
        productPrice: doc.productPrice,
        productUnit: doc.productUnit,
        availableQuantity: doc.availableQuantity,
        imageUrls: doc.imageUrls,
        pickupLocation: doc.pickupLocation,
        commissionOfferPercent: doc.commissionOfferPercent,
        negotiation: doc.negotiation,
        status: doc.status,
        moderation: doc.moderation,
        decision: doc.decision,
        createdAt: doc.createdAt ? new Date(String(doc.createdAt)).toISOString() : undefined,
      }
    })

    const nextCursor = docs.length === limit ? String(docs[docs.length - 1]?._id ?? '') : null
    return NextResponse.json({ items, nextCursor }, { status: 200 })
  } catch (error) {
    return NextResponse.json({ message: `get seller requests error ${error}` }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    const userId = session?.user?.id
    const role = session?.user?.role

    if (!userId) return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 })
    if (role !== 'user') return NextResponse.json({ message: 'Only users can submit seller requests' }, { status: 403 })

    const formData = await request.formData()

    const productName = validateName(formData.get('product_name'))
    const productDescription = validateDescription(formData.get('product_description'))
    const productCategory = validateCategory(formData.get('product_category'))
    const productPrice = parsePositivePrice(formData.get('product_price'))
    const productUnit = validateUnit(formData.get('product_unit'))
    const availableQuantity = parsePositiveInt(formData.get('available_quantity'), 'Quantity')
    const pickupAddress = validatePickupAddress(formData.get('pickup_location'))
    const suggestedStore = formData.get('suggested_store')
    const commissionOfferPercent = parsePercent(formData.get('commission_offer_percentage'), 'Commission offer percentage')

    const storeObjectId = toObjectId(suggestedStore, 'store')
    const sellerObjectId = new mongoose.Types.ObjectId(userId)

    const storeOk = await ensureStoreOwner(storeObjectId)
    if (!storeOk.ok) return NextResponse.json({ message: storeOk.message }, { status: storeOk.status })

    const sellerOk = await ensureSellerCanSubmit(sellerObjectId)
    if (!sellerOk.ok) return NextResponse.json({ message: sellerOk.message }, { status: sellerOk.status })

    const rateOk = await enforceSellerRequestRateLimit(sellerObjectId)
    if (!rateOk.ok) return NextResponse.json({ message: rateOk.message }, { status: rateOk.status })

    const imagesRaw = formData.getAll('product_images')
    const images = validateImageFiles(imagesRaw)

    const imageUrls: string[] = []
    for (const file of images) {
      const url = await uploadOnCloudinary(file)
      if (!url) {
        return NextResponse.json({ message: 'Image upload failed' }, { status: 400 })
      }
      imageUrls.push(url)
    }

    const pickupLatitude = formData.get('pickup_latitude')
    const pickupLongitude = formData.get('pickup_longitude')
    const latitude = pickupLatitude ? Number(String(pickupLatitude)) : null
    const longitude = pickupLongitude ? Number(String(pickupLongitude)) : null

    const pickupLocation: { address: string; latitude?: number; longitude?: number } = { address: pickupAddress }
    if (latitude !== null && Number.isFinite(latitude)) pickupLocation.latitude = latitude
    if (longitude !== null && Number.isFinite(longitude)) pickupLocation.longitude = longitude

    const dedupeKey = buildSellerRequestDedupeKey({
      sellerId: String(sellerObjectId),
      storeId: String(storeObjectId),
      productName,
      productCategory,
      productUnit,
      productPrice,
    })

    const created = await submitSellerRequest({
      seller: sellerObjectId,
      store: storeObjectId,
      productName,
      productDescription,
      productCategory,
      productPrice,
      productUnit,
      availableQuantity,
      imageUrls,
      pickupLocation,
      commissionOfferPercent,
      dedupeKey,
    })

    if (!created.ok) return NextResponse.json({ message: created.message }, { status: created.status })

    await createNotification({
      userId: storeObjectId,
      type: 'seller_request_created',
      title: 'New seller request',
      message: `${productName} · offered ${commissionOfferPercent}% commission`,
      href: '/admin/seller-requests',
      data: { requestId: String(created.request._id) },
    })

    const storeUser = (await User.findById(storeObjectId).select('email').lean()) as { email?: unknown } | null
    const storeEmail = typeof storeUser?.email === 'string' ? storeUser.email : ''
    if (storeEmail) {
      await sendMarketplaceEmail({
        to: storeEmail,
        subject: 'FRESHIBY · New seller request',
        html: `<p>You received a new seller request for <b>${productName}</b>.</p><p>Open: /admin/seller-requests</p>`,
      })
    }

    await emitAdminSidebarRefresh('seller-request-created', {
      requestId: String(created.request._id),
      storeId: String(storeObjectId),
    })

    return NextResponse.json({ requestId: String(created.request._id) }, { status: 201 })
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ message: error.message }, { status: error.status })
    }
    const message = error instanceof Error ? error.message : String(error)
    if (message.includes('E11000') || message.toLowerCase().includes('duplicate')) {
      return NextResponse.json({ message: 'Duplicate request detected. Please wait for review.' }, { status: 409 })
    }
    return NextResponse.json({ message: `create seller request error ${error}` }, { status: 500 })
  }
}

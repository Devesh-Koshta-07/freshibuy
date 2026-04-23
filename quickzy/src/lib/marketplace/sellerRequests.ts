import mongoose from 'mongoose'

import connectDB from '@/lib/db'
import { isAdminOrAbove } from '@/lib/rbac'
import Grocery from '@/models/grocery.model'
import SellerRequest, { type ISellerRequest } from '@/models/sellerRequest.model'
import User from '@/models/user.model'

import { SELLER_REQUESTS_PER_DAY_LIMIT } from './constants'

export async function ensureStoreOwner(storeId: mongoose.Types.ObjectId) {
  await connectDB()
  const store = (await User.findById(storeId).select('role').lean()) as { role?: unknown } | null
  if (!store || !isAdminOrAbove(store.role as string | undefined)) {
    return { ok: false as const, status: 404 as const, message: 'Store not found' }
  }
  return { ok: true as const }
}

export async function ensureSellerCanSubmit(sellerId: mongoose.Types.ObjectId) {
  await connectDB()
  const seller = (await User.findById(sellerId).select('role sellerStatus').lean()) as
    | { role?: unknown; sellerStatus?: { isSuspended?: unknown } }
    | null

  if (!seller || seller.role !== 'user') {
    return { ok: false as const, status: 404 as const, message: 'Seller not found' }
  }

  if (seller.sellerStatus && seller.sellerStatus.isSuspended === true) {
    return { ok: false as const, status: 403 as const, message: 'Seller account is suspended' }
  }

  return { ok: true as const }
}

export async function enforceSellerRequestRateLimit(sellerId: mongoose.Types.ObjectId) {
  await connectDB()
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const count = await SellerRequest.countDocuments({ seller: sellerId, createdAt: { $gte: since } })
  if (count >= SELLER_REQUESTS_PER_DAY_LIMIT) {
    return {
      ok: false as const,
      status: 429 as const,
      message: 'Too many requests today. Please try again tomorrow.',
    }
  }
  return { ok: true as const }
}

export async function submitSellerRequest(data: Omit<ISellerRequest, '_id' | 'createdAt' | 'updatedAt' | 'status' | 'moderation'>) {
  await connectDB()

  const duplicate = await SellerRequest.findOne({ dedupeKey: data.dedupeKey, status: { $in: ['pending', 'approved'] } })
    .select('_id status')
    .lean()

  if (duplicate) {
    return { ok: false as const, status: 409 as const, message: 'Duplicate request detected. Please wait for review.' }
  }

  const created = await SellerRequest.create({
    ...data,
    status: 'pending',
    moderation: { status: 'ok' },
  })

  return { ok: true as const, request: created }
}

export async function approveSellerRequest({
  requestId,
  storeId,
  decidedBy,
}: {
  requestId: mongoose.Types.ObjectId
  storeId: mongoose.Types.ObjectId
  decidedBy: mongoose.Types.ObjectId
}) {
  await connectDB()

  const request = await SellerRequest.findOne({ _id: requestId, store: storeId })
  if (!request) return { ok: false as const, status: 404 as const, message: 'Request not found' }

  if (request.status !== 'pending') {
    return { ok: false as const, status: 400 as const, message: 'Request already decided' }
  }

  if (request.moderation?.status === 'blocked') {
    return { ok: false as const, status: 403 as const, message: 'Request blocked by moderation' }
  }

  const image = request.imageUrls?.[0]
  if (!image) {
    return { ok: false as const, status: 400 as const, message: 'Request is missing images' }
  }

  const grocery = await Grocery.create({
    name: request.productName,
    category: request.productCategory,
    price: request.productPrice,
    unit: request.productUnit,
    image,
    imageUrls: request.imageUrls,
    store: request.store,
    seller: request.seller,
    sellerRequest: request._id,
    commissionRate: request.commissionOfferPercent,
    fulfillmentMethod: 'store_fulfilled',
    stock: request.availableQuantity,
    discountPercent: 0,
    isActive: true,
  })

  request.status = 'approved'
  request.decision = {
    decidedBy,
    decidedAt: new Date(),
    approvedGrocery: grocery._id,
  }
  await request.save()

  return { ok: true as const, groceryId: grocery._id, request }
}

export async function rejectSellerRequest({
  requestId,
  storeId,
  decidedBy,
  reason,
}: {
  requestId: mongoose.Types.ObjectId
  storeId: mongoose.Types.ObjectId
  decidedBy: mongoose.Types.ObjectId
  reason?: string
}) {
  await connectDB()
  const request = await SellerRequest.findOne({ _id: requestId, store: storeId })
  if (!request) return { ok: false as const, status: 404 as const, message: 'Request not found' }

  if (request.status !== 'pending') {
    return { ok: false as const, status: 400 as const, message: 'Request already decided' }
  }

  request.status = 'rejected'
  request.decision = {
    decidedBy,
    decidedAt: new Date(),
    rejectedReason: typeof reason === 'string' ? reason.trim().slice(0, 500) : undefined,
  }
  await request.save()

  return { ok: true as const, request }
}

export async function counterOfferCommission({
  requestId,
  storeId,
  decidedBy,
  percent,
  message,
}: {
  requestId: mongoose.Types.ObjectId
  storeId: mongoose.Types.ObjectId
  decidedBy: mongoose.Types.ObjectId
  percent: number
  message?: string
}) {
  await connectDB()
  const request = await SellerRequest.findOne({ _id: requestId, store: storeId })
  if (!request) return { ok: false as const, status: 404 as const, message: 'Request not found' }

  if (request.status !== 'pending') {
    return { ok: false as const, status: 400 as const, message: 'Request already decided' }
  }

  request.negotiation = {
    counterOfferPercent: percent,
    counterMessage: typeof message === 'string' ? message.trim().slice(0, 300) : undefined,
    counteredAt: new Date(),
  }
  request.decision = { ...(request.decision ?? {}), decidedBy }
  await request.save()

  return { ok: true as const, request }
}

export async function sellerAcceptCounterOffer({
  requestId,
  sellerId,
}: {
  requestId: mongoose.Types.ObjectId
  sellerId: mongoose.Types.ObjectId
}) {
  await connectDB()
  const request = await SellerRequest.findOne({ _id: requestId, seller: sellerId })
  if (!request) return { ok: false as const, status: 404 as const, message: 'Request not found' }

  if (request.status !== 'pending') {
    return { ok: false as const, status: 400 as const, message: 'Request already decided' }
  }

  const next = request.negotiation?.counterOfferPercent
  if (typeof next !== 'number' || !Number.isFinite(next)) {
    return { ok: false as const, status: 400 as const, message: 'No counter offer to accept' }
  }

  request.commissionOfferPercent = next
  request.negotiation = {
    ...request.negotiation,
    sellerAcceptedAt: new Date(),
  }
  await request.save()

  return { ok: true as const, request }
}


import crypto from 'crypto'
import mongoose from 'mongoose'

import {
  PRODUCT_CATEGORIES,
  PRODUCT_UNITS,
  SELLER_REQUEST_DESCRIPTION_MAX,
  SELLER_REQUEST_IMAGES_MAX,
  SELLER_REQUEST_IMAGE_MAX_BYTES,
  SELLER_REQUEST_NAME_MAX,
} from './constants'

export class ValidationError extends Error {
  status: number

  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export const safeTrim = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

export const clampNumber = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export const toObjectId = (value: unknown, label: string) => {
  if (typeof value !== 'string' || !mongoose.Types.ObjectId.isValid(value)) {
    throw new ValidationError(`Invalid ${label}`)
  }
  return new mongoose.Types.ObjectId(value)
}

export const normalizeName = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{N} .,&()/\-+]/gu, '')

export const parsePositivePrice = (value: unknown) => {
  const raw = safeTrim(value)
  const numeric = Number(raw.replace(/[^\d.-]/g, ''))
  if (!Number.isFinite(numeric) || numeric <= 0) {
    throw new ValidationError('Price must be a positive number')
  }
  if (numeric > 1_000_000) {
    throw new ValidationError('Price too high')
  }
  const rounded = Math.round(numeric)
  return String(Math.max(1, rounded))
}

export const parsePositiveInt = (value: unknown, label: string, max = 1_000_000) => {
  const numeric = typeof value === 'number' ? value : Number(safeTrim(value))
  if (!Number.isFinite(numeric)) throw new ValidationError(`Invalid ${label}`)
  const intValue = Math.floor(numeric)
  if (intValue <= 0) throw new ValidationError(`${label} must be positive`)
  if (intValue > max) throw new ValidationError(`${label} too high`)
  return intValue
}

export const parsePercent = (value: unknown, label: string, max = 90) => {
  const numeric = typeof value === 'number' ? value : Number(safeTrim(value))
  if (!Number.isFinite(numeric)) throw new ValidationError(`Invalid ${label}`)
  const clamped = clampNumber(numeric, 0, max)
  if (clamped !== numeric) throw new ValidationError(`${label} must be between 0 and ${max}`)
  return clamped
}

export const validateCategory = (value: unknown) => {
  const category = safeTrim(value)
  if (!category) throw new ValidationError('Category is required')
  if (!(PRODUCT_CATEGORIES as readonly string[]).includes(category)) {
    throw new ValidationError('Invalid category')
  }
  return category
}

export const validateUnit = (value: unknown) => {
  const unit = safeTrim(value)
  if (!unit) throw new ValidationError('Unit is required')
  if (!(PRODUCT_UNITS as readonly string[]).includes(unit)) {
    throw new ValidationError('Invalid unit')
  }
  return unit
}

export const validateName = (value: unknown) => {
  const name = safeTrim(value)
  if (!name) throw new ValidationError('Product name is required')
  if (name.length > SELLER_REQUEST_NAME_MAX) throw new ValidationError('Product name too long')
  if (name.length < 3) throw new ValidationError('Product name too short')
  return name
}

export const validateDescription = (value: unknown) => {
  const description = safeTrim(value)
  if (!description) throw new ValidationError('Description is required')
  if (description.length > SELLER_REQUEST_DESCRIPTION_MAX) throw new ValidationError('Description too long')
  if (description.length < 20) throw new ValidationError('Description too short')
  return description
}

export const validatePickupAddress = (value: unknown) => {
  const address = safeTrim(value)
  if (!address) throw new ValidationError('Pickup location is required')
  if (address.length > 220) throw new ValidationError('Pickup location too long')
  return address
}

export const validateImageFiles = (files: unknown[]) => {
  if (!files.length) throw new ValidationError('At least one image is required')
  if (files.length > SELLER_REQUEST_IMAGES_MAX) throw new ValidationError(`Max ${SELLER_REQUEST_IMAGES_MAX} images allowed`)

  for (const entry of files) {
    if (!(entry instanceof Blob)) {
      throw new ValidationError('Invalid image upload')
    }

    const typed = entry as Blob & { type?: unknown; size?: unknown }
    const type = typeof typed.type === 'string' ? typed.type : ''
    const size = typeof typed.size === 'number' ? typed.size : Number.NaN

    if (!type.startsWith('image/')) {
      throw new ValidationError('Only image uploads are allowed')
    }

    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(type)) {
      throw new ValidationError('Allowed image types: PNG, JPG, WebP')
    }

    if (!Number.isFinite(size) || size <= 0 || size > SELLER_REQUEST_IMAGE_MAX_BYTES) {
      throw new ValidationError(`Each image must be under ${Math.floor(SELLER_REQUEST_IMAGE_MAX_BYTES / (1024 * 1024))} MB`)
    }
  }

  return files as Blob[]
}

export const buildSellerRequestDedupeKey = ({
  sellerId,
  storeId,
  productName,
  productPrice,
  productUnit,
  productCategory,
}: {
  sellerId: string
  storeId: string
  productName: string
  productPrice: string
  productUnit: string
  productCategory: string
}) => {
  const nameNormalized = normalizeName(productName)
  const raw = `${sellerId}|${storeId}|${nameNormalized}|${productCategory}|${productUnit}|${productPrice}`
  return crypto.createHash('sha256').update(raw).digest('hex')
}


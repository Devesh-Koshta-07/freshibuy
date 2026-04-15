import mongoose from 'mongoose'

export type SellerRequestStatus = 'pending' | 'approved' | 'rejected'
export type SellerRequestModerationStatus = 'ok' | 'flagged' | 'blocked'

export interface ISellerRequest {
  _id?: mongoose.Types.ObjectId
  seller: mongoose.Types.ObjectId
  store: mongoose.Types.ObjectId

  productName: string
  productDescription: string
  productCategory: string
  productPrice: string
  productUnit: string
  availableQuantity: number
  imageUrls: string[]

  pickupLocation: {
    address: string
    latitude?: number
    longitude?: number
  }

  commissionOfferPercent: number

  negotiation?: {
    counterOfferPercent?: number
    counterMessage?: string
    counteredAt?: Date
    sellerAcceptedAt?: Date
  }

  status: SellerRequestStatus
  moderation: {
    status: SellerRequestModerationStatus
    reason?: string
    moderatedBy?: mongoose.Types.ObjectId
    moderatedAt?: Date
  }

  decision?: {
    decidedBy?: mongoose.Types.ObjectId
    decidedAt?: Date
    rejectedReason?: string
    approvedGrocery?: mongoose.Types.ObjectId
  }

  dedupeKey: string
  createdAt?: Date
  updatedAt?: Date
}

const sellerRequestSchema = new mongoose.Schema<ISellerRequest>(
  {
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    productName: { type: String, required: true, trim: true, maxlength: 90 },
    productDescription: { type: String, required: true, trim: true, maxlength: 1500 },
    productCategory: { type: String, required: true, trim: true, maxlength: 64 },
    productPrice: { type: String, required: true, trim: true, maxlength: 24 },
    productUnit: { type: String, required: true, trim: true, maxlength: 24 },
    availableQuantity: { type: Number, required: true, min: 1, max: 1000000 },
    imageUrls: {
      type: [String],
      required: true,
      validate: {
        validator: (value: unknown) => Array.isArray(value) && value.length > 0,
        message: 'At least one image is required',
      },
    },

    pickupLocation: {
      address: { type: String, required: true, trim: true, maxlength: 220 },
      latitude: { type: Number, min: -90, max: 90 },
      longitude: { type: Number, min: -180, max: 180 },
    },

    commissionOfferPercent: { type: Number, required: true, min: 0, max: 90 },

    negotiation: {
      counterOfferPercent: { type: Number, min: 0, max: 90 },
      counterMessage: { type: String, trim: true, maxlength: 300 },
      counteredAt: { type: Date },
      sellerAcceptedAt: { type: Date },
    },

    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    moderation: {
      status: {
        type: String,
        enum: ['ok', 'flagged', 'blocked'],
        default: 'ok',
        index: true,
      },
      reason: { type: String, trim: true, maxlength: 600 },
      moderatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      moderatedAt: { type: Date },
    },
    decision: {
      decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      decidedAt: { type: Date },
      rejectedReason: { type: String, trim: true, maxlength: 500 },
      approvedGrocery: { type: mongoose.Schema.Types.ObjectId, ref: 'Grocery' },
    },

    dedupeKey: { type: String, required: true, trim: true, maxlength: 128 },
  },
  { timestamps: true },
)

sellerRequestSchema.index({ store: 1, status: 1, createdAt: -1 })
sellerRequestSchema.index({ seller: 1, createdAt: -1 })
sellerRequestSchema.index(
  { dedupeKey: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['pending', 'approved'] } },
  },
)

const SellerRequest =
  mongoose.models.SellerRequest || mongoose.model<ISellerRequest>('SellerRequest', sellerRequestSchema)

export default SellerRequest

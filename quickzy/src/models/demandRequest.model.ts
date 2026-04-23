import mongoose from 'mongoose'

export interface IDemandRequest {
  _id?: mongoose.Types.ObjectId
  user: mongoose.Types.ObjectId
  productName: string
  productDescription?: string
  category: string
  area?: string
  city: string
  priceRange?: {
    min?: number
    max?: number
  }
  coords?: { type: 'Point'; coordinates: [number, number] }
  photoUrl?: string
  imageUrls?: string[]
  upvoteCount: number
  downvoteCount: number
  preorderCount: number
  commentCount: number
  status: 'open' | 'trending' | 'high_demand' | 'fulfilled'
  moderatorFlag?: string
  fulfilledBy?: mongoose.Types.ObjectId
  fulfilledProductId?: mongoose.Types.ObjectId
  comments?: Array<{
    user: mongoose.Types.ObjectId
    text: string
    parentId?: mongoose.Types.ObjectId
    createdAt?: Date
  }>
  reports?: Array<{
    user: mongoose.Types.ObjectId
    reason: string
    createdAt?: Date
  }>
  createdAt?: Date
  updatedAt?: Date
}

const demandRequestSchema = new mongoose.Schema<IDemandRequest>(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    productName: { type: String, required: true, trim: true, maxlength: 120 },
    productDescription: { type: String, trim: true, maxlength: 600 },
    category: { type: String, required: true, trim: true, maxlength: 60 },
    area: { type: String, trim: true, maxlength: 80 },
    city: { type: String, required: true, trim: true, maxlength: 80 },
    priceRange: {
      min: { type: Number, min: 0 },
      max: { type: Number, min: 0 },
    },
    coords: {
      type: {
        type: String,
        enum: ['Point'],
      },
      coordinates: {
        type: [Number],
      },
    },
    photoUrl: { type: String, trim: true, maxlength: 500 },
    imageUrls: {
      type: [String],
      default: [],
      validate: {
        validator(value: string[]) {
          return Array.isArray(value) && value.length <= 6
        },
        message: 'Demand requests can contain at most 6 images.',
      },
    },
    upvoteCount: { type: Number, default: 0, min: 0 },
    downvoteCount: { type: Number, default: 0, min: 0 },
    preorderCount: { type: Number, default: 0, min: 0 },
    commentCount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['open', 'trending', 'high_demand', 'fulfilled'],
      default: 'open',
    },
    moderatorFlag: { type: String, trim: true, maxlength: 300 },
    fulfilledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    fulfilledProductId: { type: mongoose.Schema.Types.ObjectId, ref: 'Grocery' },
    comments: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        text: { type: String, required: true, trim: true, maxlength: 500 },
        parentId: { type: mongoose.Schema.Types.ObjectId },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    reports: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        reason: { type: String, required: true, trim: true, maxlength: 240 },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true },
)

demandRequestSchema.index({ status: 1, upvoteCount: -1 })
demandRequestSchema.index({ status: 1, preorderCount: -1 })
demandRequestSchema.index({ city: 1, area: 1, category: 1 })
demandRequestSchema.index({ coords: '2dsphere' })

const DemandRequest =
  mongoose.models.DemandRequest || mongoose.model<IDemandRequest>('DemandRequest', demandRequestSchema)

export default DemandRequest

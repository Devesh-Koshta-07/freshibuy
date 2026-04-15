import mongoose from 'mongoose'

export type SellerPayoutStatus = 'pending' | 'processing' | 'paid' | 'failed'

export interface ISellerEarning {
  _id?: mongoose.Types.ObjectId
  seller: mongoose.Types.ObjectId
  store: mongoose.Types.ObjectId
  order: mongoose.Types.ObjectId
  grocery: mongoose.Types.ObjectId
  sellerRequest?: mongoose.Types.ObjectId

  quantity: number
  itemTotal: number
  sellerShare: number
  storeShare: number
  platformFee: number
  currency: string
  payoutStatus: SellerPayoutStatus
  createdAt?: Date
  updatedAt?: Date
}

const sellerEarningSchema = new mongoose.Schema<ISellerEarning>(
  {
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    store: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    grocery: { type: mongoose.Schema.Types.ObjectId, ref: 'Grocery', required: true, index: true },
    sellerRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'SellerRequest' },

    quantity: { type: Number, required: true, min: 1, max: 1000000 },
    itemTotal: { type: Number, required: true, min: 0 },
    sellerShare: { type: Number, required: true, min: 0 },
    storeShare: { type: Number, required: true, min: 0 },
    platformFee: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    payoutStatus: {
      type: String,
      enum: ['pending', 'processing', 'paid', 'failed'],
      default: 'pending',
      index: true,
    },
  },
  { timestamps: true },
)

sellerEarningSchema.index({ order: 1, grocery: 1 }, { unique: true })
sellerEarningSchema.index({ seller: 1, createdAt: -1 })

const SellerEarning =
  mongoose.models.SellerEarning || mongoose.model<ISellerEarning>('SellerEarning', sellerEarningSchema)

export default SellerEarning


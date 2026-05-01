import mongoose from 'mongoose'

export interface ISupplyBid {
  cluster: mongoose.Types.ObjectId
  seller: mongoose.Types.ObjectId // User with role='admin'
  unitPrice: number
  deliveryHours: number
  qualityCerts: string[]
  depositAmount: number
  depositTxnId?: string
  bidScore: number // weighted: price 50%, speed 30%, SRS 20%
  status: 'submitted' | 'won' | 'lost' | 'fulfilled' | 'forfeited'
  createdAt?: Date
}

const supplyBidSchema = new mongoose.Schema<ISupplyBid>(
  {
    cluster: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DemandCluster',
      required: true,
      index: true,
    },
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    unitPrice: { type: Number, required: true, min: 0 },
    deliveryHours: { type: Number, required: true, min: 1 },
    qualityCerts: { type: [String], default: [] },
    depositAmount: { type: Number, required: true, min: 0 },
    depositTxnId: { type: String },
    bidScore: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['submitted', 'won', 'lost', 'fulfilled', 'forfeited'],
      default: 'submitted',
    },
  },
  { timestamps: true },
)

supplyBidSchema.index({ cluster: 1, bidScore: -1 })

const SupplyBid =
  mongoose.models.SupplyBid || mongoose.model<ISupplyBid>('SupplyBid', supplyBidSchema)

export default SupplyBid

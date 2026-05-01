import mongoose from 'mongoose'

export interface IDemandCluster {
  _id?: mongoose.Types.ObjectId
  categoryPath: string
  city: string
  area?: string
  pincode?: string
  signalCount: number
  priceCeiling: number // P60 of priceRange.max from contributing signals
  status: 'forming' | 'active' | 'broadcast' | 'won' | 'fulfilled' | 'expired'
  isFlashCell: boolean // true if 20+ signals in 2 hours
  broadcastAt?: Date
  expiryAt?: Date
  winningBidId?: mongoose.Types.ObjectId
  contributorIds: mongoose.Types.ObjectId[]
  createdAt?: Date
  updatedAt?: Date
}

const clusterSchema = new mongoose.Schema<IDemandCluster>(
  {
    categoryPath: { type: String, required: true },
    city: { type: String, required: true },
    area: { type: String },
    pincode: { type: String },
    signalCount: { type: Number, default: 0 },
    priceCeiling: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['forming', 'active', 'broadcast', 'won', 'fulfilled', 'expired'],
      default: 'forming',
    },
    isFlashCell: { type: Boolean, default: false },
    broadcastAt: { type: Date },
    expiryAt: { type: Date },
    winningBidId: { type: mongoose.Schema.Types.ObjectId, ref: 'SupplyBid' },
    contributorIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'User',
      default: [],
    },
  },
  { timestamps: true },
)

clusterSchema.index({ status: 1, city: 1 })
clusterSchema.index({ categoryPath: 1, city: 1, area: 1 })

const DemandCluster =
  mongoose.models.DemandCluster ||
  mongoose.model<IDemandCluster>('DemandCluster', clusterSchema)

export default DemandCluster

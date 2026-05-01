import mongoose from 'mongoose'

export interface ICommercePool {
  city: string
  area?: string
  quarter: string // '2025-Q2'
  totalGmv: number
  poolAmount: number // 2% of totalGmv
  adminReserve: number // 5% of poolAmount
  status: 'accumulating' | 'distributing' | 'distributed'
  distributedAt?: Date
}

const poolSchema = new mongoose.Schema<ICommercePool>(
  {
    city: { type: String, required: true },
    area: { type: String },
    quarter: { type: String, required: true },
    totalGmv: { type: Number, default: 0 },
    poolAmount: { type: Number, default: 0 },
    adminReserve: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['accumulating', 'distributing', 'distributed'],
      default: 'accumulating',
    },
    distributedAt: { type: Date },
  },
  { timestamps: true },
)

poolSchema.index({ city: 1, area: 1, quarter: 1 }, { unique: true })

const CommercePool =
  mongoose.models.CommercePool ||
  mongoose.model<ICommercePool>('CommercePool', poolSchema)

export default CommercePool

import mongoose from 'mongoose'

interface ICodSettlement {
  _id?: mongoose.Types.ObjectId
  store: mongoose.Types.ObjectId
  deliveryBoy: mongoose.Types.ObjectId
  order: mongoose.Types.ObjectId
  amount: number
  status: 'pending' | 'collected'
  collectedAt: Date | null
  collectedBy: mongoose.Types.ObjectId | null
  notes: string
  createdAt?: Date
  updatedAt?: Date
}

const codSettlementSchema = new mongoose.Schema<ICodSettlement>(
  {
    store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    deliveryBoy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ['pending', 'collected'],
      default: 'pending',
      index: true,
    },
    collectedAt: {
      type: Date,
      default: null,
    },
    collectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    notes: {
      type: String,
      default: '',
    },
  },
  { timestamps: true, versionKey: false },
)

// Unique: one settlement per order
codSettlementSchema.index({ order: 1 }, { unique: true })
// Fast lookup: pending settlements grouped by delivery boy
codSettlementSchema.index({ deliveryBoy: 1, status: 1, createdAt: -1 })
codSettlementSchema.index({ store: 1, status: 1, deliveryBoy: 1, createdAt: -1 })

const CodSettlement =
  mongoose.models.CodSettlement ||
  mongoose.model<ICodSettlement>('CodSettlement', codSettlementSchema)

export default CodSettlement

import mongoose from 'mongoose'

export interface IDeliveryPayout {
  _id?: mongoose.Types.ObjectId
  store: mongoose.Types.ObjectId
  deliveryBoy: mongoose.Types.ObjectId
  orders: mongoose.Types.ObjectId[]
  deliveryOrderCount: number
  totalOrderValue: number
  commissionAmount: number
  commissionPercent: number
  cadence: 'daily' | 'weekly' | 'monthly' | 'all'
  coveredFrom: Date | null
  coveredTo: Date | null
  paidAt: Date
  paidBy: mongoose.Types.ObjectId
  notes: string
  createdAt?: Date
  updatedAt?: Date
}

const deliveryPayoutSchema = new mongoose.Schema<IDeliveryPayout>(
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
    orders: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'Order',
      default: [],
    },
    deliveryOrderCount: {
      type: Number,
      required: true,
      min: 0,
    },
    totalOrderValue: {
      type: Number,
      required: true,
      min: 0,
    },
    commissionAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    commissionPercent: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    cadence: {
      type: String,
      enum: ['daily', 'weekly', 'monthly', 'all'],
      default: 'all',
    },
    coveredFrom: {
      type: Date,
      default: null,
    },
    coveredTo: {
      type: Date,
      default: null,
    },
    paidAt: {
      type: Date,
      required: true,
      default: () => new Date(),
    },
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true, versionKey: false },
)

deliveryPayoutSchema.index({ store: 1, paidAt: -1 })
deliveryPayoutSchema.index({ deliveryBoy: 1, paidAt: -1 })
deliveryPayoutSchema.index({ orders: 1 })

const DeliveryPayout =
  mongoose.models.DeliveryPayout ||
  mongoose.model<IDeliveryPayout>('DeliveryPayout', deliveryPayoutSchema)

export default DeliveryPayout

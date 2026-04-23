import mongoose from 'mongoose'

export interface IDemandPreorder {
  _id?: mongoose.Types.ObjectId
  request: mongoose.Types.ObjectId
  user: mongoose.Types.ObjectId
  status?: 'interest' | 'locked_in'
  amountPaid?: number
  currency?: string
  stripeSessionId?: string
  stripePaymentIntentId?: string
  createdAt?: Date
}

const demandPreorderSchema = new mongoose.Schema<IDemandPreorder>(
  {
    request: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DemandRequest',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['interest', 'locked_in'],
      default: 'interest',
    },
    amountPaid: { type: Number, min: 0, default: 0 },
    currency: { type: String, trim: true, default: 'inr' },
    stripeSessionId: { type: String, trim: true },
    stripePaymentIntentId: { type: String, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

demandPreorderSchema.index({ request: 1, user: 1 }, { unique: true })

const DemandPreorder =
  mongoose.models.DemandPreorder || mongoose.model<IDemandPreorder>('DemandPreorder', demandPreorderSchema)

export default DemandPreorder
